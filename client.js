window.__ModuleLoader__.load({
  id: "dsh-opendesign-monitor",
  factory(require) {
    const React = require("react");
    const ReactDOMClient = require("react-dom/client");
    const e = React.createElement;

    const SIDEBAR_SELECTOR = '[data-pane="sidebar"], [class*="sidebarCol"]';
    const FOOT_SELECTOR = '[class*="footArea"]';
    const SETTINGS_SELECTOR = '[class*="settingsArea"]';
    const USAGE_CARD_SELECTOR = "[data-dsh-usage-foot-card]";
    const STYLE_ID = "dsh-opendesign-monitor-style";

    const zh = {
      cardTitle: "OpenDesign",
      plan: "Coding Plan",
      today: "今日",
      refresh: "刷新",
      refreshing: "刷新中…",
      loading: "读取中…",
      used: "已用",
      updatedAt: (t) => `更新于 ${t}`,
      resetDue: "即将重置",
      resetDays: (n) => `${n} 天后重置`,
      resetHours: (n) => `${n} 小时后重置`,
      resetMinutes: (n) => `${n} 分钟后重置`,
      window5h: "5小时",
      window7d: "7天",
      noPlanWindows: "未获取到套餐窗口",
      notConfigured: "未找到 vela 或未登录 OpenDesign",
      creditsTitle: (u, l, t) => `已用 ${u} / ${l} credits · 重置于 ${t}`,
      balanceTitle: (b, s, r) => `钱包余额 ${b}（订阅 ${s} + 充值 ${r}）`,
      balanceTitlePlain: (b) => `钱包余额 ${b}`,
    };
    const en = {
      cardTitle: "OpenDesign",
      plan: "Coding Plan",
      today: "Today",
      refresh: "Refresh",
      refreshing: "Refreshing…",
      loading: "Loading…",
      used: "used",
      updatedAt: (t) => `Updated ${t}`,
      resetDue: "resets soon",
      resetDays: (n) => `resets in ${n}d`,
      resetHours: (n) => `resets in ${n}h`,
      resetMinutes: (n) => `resets in ${n}m`,
      window5h: "5h",
      window7d: "7d",
      noPlanWindows: "No plan windows",
      notConfigured: "vela not found or OpenDesign not signed in",
      creditsTitle: (u, l, t) => `${u} / ${l} credits used · resets ${t}`,
      balanceTitle: (b, s, r) => `Wallet balance ${b} (subscription ${s} + recharge ${r})`,
      balanceTitlePlain: (b) => `Wallet balance ${b}`,
    };

    function strings() {
      const lang = (document.documentElement.lang || "zh").toLowerCase();
      return lang.startsWith("en") ? en : zh;
    }

    function formatUsd(value) {
      if (value === null || value === undefined || value === "") return "—";
      const n = Number(value);
      return Number.isFinite(n) ? `$${n.toFixed(2)}` : "—";
    }

    function formatPct(value) {
      if (typeof value !== "number" || !Number.isFinite(value)) return "—";
      const v = Math.min(100, Math.max(0, value));
      if (v > 0 && v < 0.05) return "<0.1%";
      return `${v.toFixed(1)}%`;
    }

    function formatExact(iso) {
      if (typeof iso !== "string" || iso === "") return "";
      const ms = Date.parse(iso);
      return Number.isFinite(ms) ? new Date(ms).toLocaleString() : "";
    }

    function formatClock(iso) {
      if (typeof iso !== "string" || iso === "") return "";
      const ms = Date.parse(iso);
      if (!Number.isFinite(ms)) return "";
      try {
        return new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      } catch {
        return "";
      }
    }

    function formatCountdown(resetsAt, S) {
      if (typeof resetsAt !== "string" || resetsAt === "") return "";
      const end = Date.parse(resetsAt);
      if (!Number.isFinite(end)) return "";
      const diff = end - Date.now();
      if (diff <= 0) return S.resetDue;
      const day = 86_400_000;
      const hour = 3_600_000;
      if (diff >= day) return S.resetDays(Math.floor(diff / day));
      if (diff >= hour) return S.resetHours(Math.floor(diff / hour));
      return S.resetMinutes(Math.max(1, Math.ceil(diff / 60_000)));
    }

    function formatCredits(value) {
      return typeof value === "string" || typeof value === "number" ? String(value) : "—";
    }

    const CSS = [
      ".odm-card{box-sizing:border-box;width:100%;color:inherit;background:color-mix(in srgb, currentColor 4%, transparent);border:1px solid color-mix(in srgb, currentColor 7%, transparent);border-radius:12px;margin:2px 0 4px;padding:8px 10px 7px;display:flex;flex-direction:column;gap:4px;font:inherit;font-size:12px;line-height:1.45;font-variant-numeric:tabular-nums;text-align:left}",
      ".odm-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px}",
      ".odm-title{display:inline-flex;align-items:center;gap:6px;font-weight:600;font-size:12px;opacity:.85;white-space:nowrap;min-width:0;overflow:hidden;text-overflow:ellipsis}",
      ".odm-dot{width:7px;height:7px;border-radius:50%;background:#22a06b;flex:none;box-shadow:0 0 0 2px color-mix(in srgb,#22a06b 20%,transparent)}",
      ".odm-dot-idle{background:#9aa4ae;box-shadow:none}",
      ".odm-dot-bad{background:#d9534f;box-shadow:none}",
      ".odm-badge{font-size:9px;font-weight:600;letter-spacing:.04em;padding:0 5px;border-radius:999px;background:color-mix(in srgb,currentColor 9%,transparent);opacity:.75}",
      ".odm-balance{font-size:15px;font-weight:650;white-space:nowrap}",
      ".odm-line{display:flex;justify-content:space-between;align-items:baseline;gap:8px;white-space:nowrap;opacity:.82;font-size:12px}",
      ".odm-line .odm-reset{opacity:.72;font-size:11px;flex:none}",
      ".odm-muted{opacity:.55}",
      ".odm-note{font-size:11px;opacity:.6;overflow-wrap:anywhere;white-space:normal}",
      ".odm-foot{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:1px;font-size:11px;opacity:.65;white-space:nowrap}",
      ".odm-foot .odm-meta{display:inline-flex;align-items:center;gap:4px;min-width:0;overflow:hidden;text-overflow:ellipsis}",
      ".odm-refresh{appearance:none;border:none;background:none;color:inherit;font:inherit;font-size:11px;cursor:pointer;padding:1px 5px;border-radius:5px;opacity:.8}",
      ".odm-refresh:hover:not(:disabled){background:color-mix(in srgb,currentColor 8%,transparent);opacity:1}",
      ".odm-refresh:disabled{cursor:default;opacity:.45}",
      ".odm-error{font-size:12px;line-height:1.45;color:var(--dsw-alias-state-error-primary,#dc2626);overflow-wrap:anywhere}",
      "[data-sidebar-collapsed] .odm-card,[data-dsh-frame][data-sidebar-collapsed] .odm-card{display:none}",
    ].join("\n");

    function windowRow(win, label, S) {
      const pct = formatPct(win.usedPercent);
      const resetText = formatCountdown(win.resetsAt, S);
      const exactReset = formatExact(win.resetsAt);
      const usedTitle = S.creditsTitle(
        formatCredits(win.usedCredits),
        formatCredits(win.limitCredits),
        exactReset || "—",
      );
      return e("div", { className: "odm-line", key: win.key },
        e("span", { title: usedTitle }, `${label} · ${S.used} ${pct}`),
        resetText !== "" ? e("span", { className: "odm-reset", title: exactReset ? `重置于 ${exactReset}` : undefined }, resetText) : null,
      );
    }

    function OpenDesignCard() {
      const [state, setState] = React.useState(null);
      const [error, setError] = React.useState(null);
      const [refreshing, setRefreshing] = React.useState(false);
      const [, setTick] = React.useState(0);
      const S = strings();

      const load = React.useCallback(async (force) => {
        if (force) setRefreshing(true);
        try {
          const response = await fetch(force ? "api/opendesign-usage/refresh" : "api/opendesign-usage/state", {
            method: force ? "POST" : "GET",
            credentials: "same-origin",
            headers: { Accept: "application/json" },
          });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const data = await response.json();
          setState(data);
          setError(data && data.ok === false && data.error ? data.error : null);
        } catch (err) {
          setError({ code: "NETWORK", message: err && err.message ? err.message : "request failed" });
        } finally {
          setRefreshing(false);
        }
      }, []);

      React.useEffect(() => {
        load(false);
      }, [load]);

      const pollMs = state && Number.isFinite(state.pollIntervalMs) ? Math.max(10_000, state.pollIntervalMs) : 30_000;
      React.useEffect(() => {
        const timer = setInterval(() => {
          if (document.visibilityState === "visible") load(false);
        }, pollMs);
        const onVisibility = () => {
          if (document.visibilityState === "visible") load(false);
        };
        document.addEventListener("visibilitychange", onVisibility);
        return () => {
          clearInterval(timer);
          document.removeEventListener("visibilitychange", onVisibility);
        };
      }, [load, pollMs]);

      React.useEffect(() => {
        const timer = setInterval(() => setTick((n) => n + 1), 30_000);
        return () => clearInterval(timer);
      }, []);

      const cardProps = { className: "odm-card", "data-dsh-opendesign-card": "1" };

      if (state === null && error === null) {
        return e("div", cardProps,
          e("div", { className: "odm-head" },
            e("span", { className: "odm-title" },
              e("span", { className: "odm-dot odm-dot-idle" }),
              S.cardTitle,
            ),
            e("span", { className: "odm-balance" }, "…"),
          ),
          e("div", { className: "odm-line odm-muted" }, S.loading),
        );
      }

      if (state === null || state.ok === false) {
        const message = error && error.message ? error.message : S.notConfigured;
        return e("div", cardProps,
          e("div", { className: "odm-head" },
            e("span", { className: "odm-title" },
              e("span", { className: "odm-dot odm-dot-bad" }),
              S.cardTitle,
            ),
            e("button", {
              type: "button",
              className: "odm-refresh",
              onClick: () => load(true),
              disabled: refreshing,
            }, refreshing ? S.refreshing : S.refresh),
          ),
          e("div", { className: "odm-error", title: message }, message),
        );
      }

      const wallet = state.wallet && typeof state.wallet === "object" ? state.wallet : {};
      const plan = state.plan && typeof state.plan === "object" ? state.plan : null;
      const windows = plan && Array.isArray(plan.windows) ? plan.windows : [];
      const w5 = windows.find((w) => w && w.key === "5h");
      const w7 = windows.find((w) => w && w.key === "week");
      const tier = String(wallet.membershipTier || (plan && plan.tier) || "").toUpperCase();
      const balanceText = formatUsd(wallet.balanceUsd);
      const hasSplit = wallet.subscriptionCreditsUsd !== null && wallet.subscriptionCreditsUsd !== undefined
        || wallet.rechargeCreditsUsd !== null && wallet.rechargeCreditsUsd !== undefined;
      const balanceTitle = hasSplit
        ? S.balanceTitle(balanceText, formatUsd(wallet.subscriptionCreditsUsd), formatUsd(wallet.rechargeCreditsUsd))
        : S.balanceTitlePlain(balanceText);
      const updated = formatClock(state.fetchedAt);
      const fetchedTitle = formatExact(state.fetchedAt);
      const planError = state.planError && state.planError.message ? state.planError.message : "";
      const rows = [];
      if (w7) rows.push(windowRow(w7, S.window7d, S));
      if (w5) rows.unshift(windowRow(w5, S.window5h, S));

      return e("div", cardProps,
        e("div", { className: "odm-head", title: `${S.cardTitle} · ${S.plan}` },
          e("span", { className: "odm-title" },
            e("span", { className: "odm-dot" }),
            S.cardTitle,
            tier !== "" ? e("span", { className: "odm-badge" }, tier) : null,
          ),
          e("span", { className: "odm-balance", title: balanceTitle }, balanceText),
        ),
        rows.length > 0 ? rows : e("div", { className: "odm-note", title: planError || undefined }, S.noPlanWindows),
        e("div", { className: "odm-foot" },
          e("span", { title: balanceTitle }, `${S.today} ${formatUsd(wallet.todayConsumedUsd)}`),
          e("span", { className: "odm-meta" },
            e("span", { title: fetchedTitle ? `更新于 ${fetchedTitle}` : undefined }, S.updatedAt(updated)),
            e("button", {
              type: "button",
              className: "odm-refresh",
              onClick: () => load(true),
              disabled: refreshing,
              title: S.refresh,
            }, refreshing ? S.refreshing : S.refresh),
          ),
        ),
      );
    }

    function apply(ctx) {
      let style = document.getElementById(STYLE_ID);
      if (style === null) {
        style = document.createElement("style");
        style.id = STYLE_ID;
        style.textContent = CSS;
        document.head.appendChild(style);
      }

      const container = document.createElement("div");
      container.setAttribute("data-dsh-opendesign-card", "");
      const root = ReactDOMClient.createRoot(container);
      root.render(e(OpenDesignCard, {}));

      const place = () => {
        const sidebar = document.querySelector(SIDEBAR_SELECTOR);
        if (sidebar === null) return;
        const foot = sidebar.querySelector(FOOT_SELECTOR) || sidebar;
        const settings = foot.querySelector(SETTINGS_SELECTOR);
        const usageCard = foot.querySelector(USAGE_CARD_SELECTOR);
        const anchor = usageCard || settings;
        if (anchor !== null) {
          if (container.nextElementSibling !== anchor) foot.insertBefore(container, anchor);
        } else if (container.parentNode !== foot) {
          foot.appendChild(container);
        }
      };

      place();
      let scheduled = false;
      const observer = new MutationObserver(() => {
        if (scheduled) return;
        scheduled = true;
        const run = () => {
          scheduled = false;
          place();
        };
        if (typeof requestAnimationFrame === "function") requestAnimationFrame(run);
        else setTimeout(run, 16);
      });
      observer.observe(document.body, { childList: true, subtree: true });

      ctx.effect(() => () => {
        observer.disconnect();
        try {
          root.unmount();
        } catch {}
        container.remove();
        if (style !== null && style.parentNode !== null) style.remove();
      }, "dsh-opendesign-monitor: sidebar card");
    }

    return { inject: [], apply };
  },
});
