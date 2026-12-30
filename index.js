/**
 * Host half of dsh-opendesign-monitor.
 *
 * Queries the OpenDesign Cloud wallet balance and Coding Plan usage through the
 * official vela CLI. The CLI's local login session is reused; this plugin never
 * stores or returns credentials.
 */
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export const name = "dsh-opendesign-monitor";
export const inject = ["webServer", "connection"];

const DEFAULT_CACHE_TTL_MS = 20_000;
const MIN_FORCE_INTERVAL_MS = 5_000;
const MAX_BUFFER = 2 * 1024 * 1024;

function text(value) {
	return typeof value === "string" ? value.trim() : "";
}

function parseConfig(raw) {
	const cfg = raw && typeof raw === "object" ? raw : {};
	const cacheTtlSeconds = Number.isFinite(cfg.cacheTtlSeconds)
		? Math.max(0, Math.min(600, cfg.cacheTtlSeconds))
		: DEFAULT_CACHE_TTL_MS / 1000;
	const intervalSeconds = Number.isFinite(cfg.intervalSeconds)
		? Math.max(10, Math.min(3600, Math.round(cfg.intervalSeconds)))
		: 30;
	return {
		velaPath: text(cfg.velaPath),
		workspaceId: text(cfg.workspaceId),
		cacheTtlMs: cacheTtlSeconds * 1000,
		intervalSeconds,
	};
}

function dshHome() {
	return text(process.env.DSH_HOME) || join(homedir(), ".dsh");
}

function findOnPath(names) {
	const pathEnv = process.env.PATH || process.env.Path || "";
	for (const dir of pathEnv.split(delimiter)) {
		const trimmed = dir.trim().replace(/^"|"$/g, "");
		if (!trimmed) continue;
		for (const name of names) {
			const candidate = join(trimmed, name);
			try {
				if (existsSync(candidate)) return candidate;
			} catch {}
		}
	}
	return "";
}

function resolveVela(cfg) {
	const explicit = cfg.velaPath || text(process.env.OPENDESIGN_VELA_PATH);
	if (explicit) {
		const resolved = resolve(explicit);
		return existsSync(resolved) ? resolved : "";
	}
	const windows = process.platform === "win32";
	const names = windows ? ["vela.exe", "vela.cmd", "vela.bat", "vela"] : ["vela"];
	const candidates = [];
	for (const name of names) candidates.push(join(dshHome(), "bin", name));
	if (windows) {
		const local = process.env.LOCALAPPDATA || join(homedir(), "AppData", "Local");
		candidates.push(join(local, "Programs", "Open Design", "resources", "open-design", "bin", "vela.exe"));
	} else if (process.platform === "darwin") {
		candidates.push("/Applications/Open Design.app/Contents/Resources/open-design/bin/vela");
	} else {
		candidates.push(join(homedir(), ".local", "share", "open-design", "bin", "vela"));
	}
	for (const candidate of candidates) {
		try {
			if (existsSync(candidate)) return candidate;
		} catch {}
	}
	return findOnPath(names);
}

function runVela(bin, args, timeoutMs) {
	return execFileAsync(bin, args, {
		timeout: timeoutMs,
		windowsHide: true,
		maxBuffer: MAX_BUFFER,
		encoding: "utf8",
	}).then((result) => String(result.stdout || "").trim());
}

function errorText(error) {
	const parts = [error && error.stderr, error && error.stdout, error && error.message].filter((value) => typeof value === "string" && value.trim());
	return parts.join("\n").trim();
}

function classifyError(error) {
	const message = errorText(error);
	if (/not logged in|vela login|unauthori[sz]ed|auth_required|invalid.?token/i.test(message) || /\b(401|403)\b/.test(message)) {
		return { code: "AUTH_REQUIRED", message: "OpenDesign 未登录或登录已失效，请在本机运行 vela login" };
	}
	if (/unknown command|unknown flag|no such command|usage:/i.test(message)) {
		return { code: "CLI_UNSUPPORTED", message: "本机 vela CLI 版本过旧，请升级 OpenDesign 或 vela" };
	}
	if (error && (error.killed || error.code === "ETIMEDOUT" || /timed out|timeout/i.test(message))) {
		return { code: "CLI_TIMEOUT", message: "vela 命令超时，请稍后重试" };
	}
	if (error && error.code === "ENOENT") {
		return { code: "VELA_MISSING", message: "未找到 vela CLI，请先安装 OpenDesign 或 vela" };
	}
	return { code: "CLI_FAILED", message: (message || "vela 执行失败").slice(0, 200) };
}

function parseJson(textValue, label) {
	try {
		const parsed = JSON.parse(textValue);
		if (parsed && typeof parsed === "object") return parsed;
	} catch {}
	const error = new Error(`${label} 返回了无法解析的内容`);
	error.code = "PARSE_ERROR";
	throw error;
}

async function discoverWorkspace(bin) {
	try {
		const raw = parseJson(await runVela(bin, ["team-projects", "list"], 20_000), "vela team-projects list");
		return text(raw.workspaceId);
	} catch {
		return "";
	}
}

function pickMoney(value) {
	return typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value.trim()) ? value.trim() : null;
}

function normalizeWallet(raw) {
	return {
		balanceUsd: pickMoney(raw.balanceUsd),
		todayConsumedUsd: pickMoney(raw.todayConsumedUsd),
		subscriptionCreditsUsd: pickMoney(raw.subscriptionCreditsUsd),
		rechargeCreditsUsd: pickMoney(raw.rechargeCreditsUsd),
		membershipTier: text(raw.membershipTier) || null,
		billingInterval: text(raw.billingInterval) || null,
		subscriptionStatus: text(raw.subscriptionStatus) || null,
	};
}

function normalizePlan(raw) {
	const plan = raw.codingPlan && typeof raw.codingPlan === "object" ? raw.codingPlan : {};
	const windows = [];
	for (const row of Array.isArray(plan.windows) ? plan.windows : []) {
		const duration = Number(row && row.durationSeconds);
		const key = duration === 18_000 ? "5h" : duration === 604_800 ? "week" : null;
		if (key === null) continue;
		const used = Number(row.usedCredits);
		const limit = Number(row.limitCredits);
		const remaining = Number(row.remainingCredits);
		if (!Number.isFinite(used) || !Number.isFinite(limit) || limit <= 0) continue;
		windows.push({
			key,
			durationSeconds: duration,
			usedCredits: row.usedCredits,
			limitCredits: row.limitCredits,
			remainingCredits: Number.isFinite(remaining) ? row.remainingCredits : String(Math.max(0, limit - used)),
			usedPercent: Math.min(100, Math.max(0, (used / limit) * 100)),
			resetsAt: typeof row.resetsAt === "string" ? row.resetsAt : null,
			resetMode: typeof row.resetMode === "string" ? row.resetMode : null,
		});
	}
	return {
		eligible: plan.eligible === true,
		tier: text(plan.tier) || null,
		windows,
	};
}

async function queryOpenDesign(cfg) {
	const fetchedAt = new Date().toISOString();
	const bin = resolveVela(cfg);
	if (!bin) {
		return { ok: false, fetchedAt, error: { code: "VELA_MISSING", message: "未找到 vela CLI，请先安装 OpenDesign 或 vela" } };
	}
	let workspaceId = cfg.workspaceId || text(process.env.OPENDESIGN_WORKSPACE_ID);
	if (!workspaceId) workspaceId = await discoverWorkspace(bin);

	let wallet = null;
	let plan = null;
	let walletError = null;
	let planError = null;

	try {
		const raw = parseJson(await runVela(bin, ["billing", "summary", "--format", "json"], 30_000), "vela billing summary");
		wallet = normalizeWallet(raw);
	} catch (error) {
		walletError = classifyError(error);
	}

	if (workspaceId) {
		try {
			const raw = parseJson(
				await runVela(bin, ["billing", "preflight", "--workspace-id", workspaceId, "--format", "json"], 60_000),
				"vela billing preflight",
			);
			plan = normalizePlan(raw);
		} catch (error) {
			planError = classifyError(error);
		}
	} else {
		planError = { code: "WORKSPACE_REQUIRED", message: "未找到 workspace ID，请在插件配置中填写 workspaceId" };
	}

	if (wallet === null && plan === null) {
		const error = walletError || planError || { code: "CLI_FAILED", message: "vela 执行失败" };
		return { ok: false, fetchedAt, error, workspaceId: workspaceId || null };
	}
	return {
		ok: true,
		fetchedAt,
		workspaceId: workspaceId || null,
		wallet,
		plan,
		walletError,
		planError,
	};
}

function registerProtectedRoute(ctx, connection, route) {
	const wrapped = {
		...route,
		auth: "required",
		handler: (request, response, peer) => {
			const rejection = typeof connection?.requestRejection === "function"
				? connection.requestRejection(request)
				: peer?.signal?.aborted === false ? undefined : 403;
			if (rejection !== undefined) {
				response.writeHead(rejection, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
				response.end(rejection === 401 ? "unauthorized" : "forbidden");
				return;
			}
			return route.handler(request, response);
		},
	};
	return ctx.webServer.register(wrapped);
}

function sendJson(response, status, payload) {
	response.writeHead(status, {
		"Content-Type": "application/json; charset=utf-8",
		"Cache-Control": "no-store",
	});
	response.end(JSON.stringify(payload));
}

export function apply(ctx, rawConfig) {
	const cfg = parseConfig(rawConfig);
	let connection;
	try {
		connection = typeof ctx.get === "function" ? ctx.get("connection") : undefined;
	} catch {}
	let cached = null;
	let cachedAt = 0;
	let inflight = null;
	let lastForceAt = 0;
	let knownWorkspace = cfg.workspaceId;

	async function load(force) {
		const now = Date.now();
		if (force) {
			if (cached !== null && now - lastForceAt < MIN_FORCE_INTERVAL_MS) return cached;
			lastForceAt = now;
		} else if (cached !== null && now - cachedAt < cfg.cacheTtlMs) {
			return cached;
		}
		if (inflight !== null) return inflight;
		inflight = queryOpenDesign({ ...cfg, workspaceId: knownWorkspace })
			.then((state) => {
				if (state.workspaceId) knownWorkspace = state.workspaceId;
				cached = state;
				cachedAt = Date.now();
				return state;
			})
			.finally(() => {
				inflight = null;
			});
		return inflight;
	}

	const payload = (state) => ({ ...state, pollIntervalMs: cfg.intervalSeconds * 1000 });

	ctx.effect(() => registerProtectedRoute(ctx, connection, {
		kind: "exact",
		path: "/api/opendesign-usage/state",
		handler: async (request, response) => {
			if (request.method !== "GET") {
				sendJson(response, 405, { ok: false, error: { code: "METHOD_NOT_ALLOWED", message: "GET required" } });
				return;
			}
			try {
				sendJson(response, 200, payload(await load(false)));
			} catch (error) {
				sendJson(response, 200, payload({
					ok: false,
					fetchedAt: new Date().toISOString(),
					error: { code: "INTERNAL", message: String(error && error.message ? error.message : error).slice(0, 200) },
				}));
			}
		},
	}), "dsh-opendesign-monitor: state route");

	ctx.effect(() => registerProtectedRoute(ctx, connection, {
		kind: "exact",
		path: "/api/opendesign-usage/refresh",
		handler: async (request, response) => {
			if (request.method !== "POST") {
				sendJson(response, 405, { ok: false, error: { code: "METHOD_NOT_ALLOWED", message: "POST required" } });
				return;
			}
			try {
				sendJson(response, 200, payload(await load(true)));
			} catch (error) {
				sendJson(response, 200, payload({
					ok: false,
					fetchedAt: new Date().toISOString(),
					error: { code: "INTERNAL", message: String(error && error.message ? error.message : error).slice(0, 200) },
				}));
			}
		},
	}), "dsh-opendesign-monitor: refresh route");
}
