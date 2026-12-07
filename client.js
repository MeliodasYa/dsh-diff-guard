/**
 * dsh-diff-guard — Browser UI (Apple HIG Code Review Workbench, zero external deps).
 */
window.__ModuleLoader__.load({
  id: "dsh-diff-guard",
  factory: (require) => {
    const React = require("react");
    const { useState, useEffect, useCallback, useMemo } = React;
    const h = React.createElement;

    const PANEL_ID = "dsh-diff-guard-panel";
    const SIDE_ID = "dsh-diff-guard-side";
    const API_BASE = "/dsh-diff-guard/api";
    const STYLE_ID = "dsh-diff-guard-style";

    const I18N = {
      en: {
        title: "DiffGuard",
        subtitle: "AI Code Review & Anti-Silent-Edit Workbench",
        all: "All",
        unstaged: "Unstaged",
        staged: "Staged",
        files: "Files",
        signals: "Risk Signals",
        refresh: "Refresh",
        cwdPlaceholder: "Repository path (defaults to active workspace)...",
        scan: "Scan",
        approve: "Approve",
        needsFix: "Needs Fix",
        revertHunk: "Revert Hunk",
        revertFile: "Revert File",
        sendToChat: "Send Fix Items to Chat",
        copyFeedback: "Copy Feedback",
        copied: "Copied",
        sentToChat: "Inserted into chat draft",
        noChanges: "Clean working tree — no pending diffs in this scope.",
        notGit: "Directory is not a Git repository. Enter a valid Git workspace path above.",
        notePlaceholder: "Add review note for AI...",
        approvedTag: "Approved",
        needsFixTag: "Needs Fix",
      },
      zh: {
        title: "DiffGuard 代码审查台",
        subtitle: "AI 静默改坏嗅探与逐块极速回退",
        all: "全部",
        unstaged: "未暂存",
        staged: "已暂存",
        files: "变更文件",
        signals: "风险信号",
        refresh: "刷新",
        cwdPlaceholder: "输入 Git 仓库路径（默认跟随当前会话工作区）...",
        scan: "扫描",
        approve: "通过",
        needsFix: "打回重改",
        revertHunk: "撤销此块",
        revertFile: "回退整文件",
        sendToChat: "发送修改清单到对话",
        copyFeedback: "复制清单",
        copied: "已复制",
        sentToChat: "已写入输入框草稿",
        noChanges: "当前工作区非常干净，没有待审查的代码变更。",
        notGit: "当前目录不是 Git 仓库，请在上方输入有效仓库路径。",
        notePlaceholder: "填写打回意见（如：恢复被删掉的边界校验）...",
        approvedTag: "已通过",
        needsFixTag: "待重改",
      },
    };

    const CSS = `
.dg-root {
  --dg-bg: #f5f5f7; --dg-surface: #ffffff; --dg-surface-2: rgba(255,255,255,0.78);
  --dg-fill: rgba(118,118,128,0.12); --dg-fill-2: rgba(118,118,128,0.06);
  --dg-border: rgba(60,60,67,0.12); --dg-text: #1d1d1f; --dg-text-2: rgba(29,29,31,0.68);
  --dg-text-3: rgba(29,29,31,0.45);
  --dg-blue: #0071e3; --dg-blue-tint: rgba(0,113,227,0.12);
  --dg-green: #248a3d; --dg-green-tint: rgba(52,199,89,0.14);
  --dg-orange: #c96a00; --dg-orange-tint: rgba(255,149,0,0.15);
  --dg-red: #d70015; --dg-red-tint: rgba(255,59,48,0.14);
  --dg-font: -apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "PingFang SC", sans-serif;
  --dg-mono: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  font-family: var(--dg-font); color: var(--dg-text); background: var(--dg-bg);
  height: 100%; display: flex; flex-direction: column; overflow: hidden;
  -webkit-font-smoothing: antialiased;
}
html.dark .dg-root, [data-theme="dark"] .dg-root, [data-color-mode="dark"] .dg-root {
  --dg-bg: #000000; --dg-surface: #1c1c1e; --dg-surface-2: rgba(28,28,30,0.78);
  --dg-fill: rgba(118,118,128,0.24); --dg-fill-2: rgba(118,118,128,0.16);
  --dg-border: rgba(255,255,255,0.12); --dg-text: #f5f5f7; --dg-text-2: rgba(245,245,247,0.72);
  --dg-text-3: rgba(245,245,247,0.45);
  --dg-blue: #0a84ff; --dg-blue-tint: rgba(10,132,255,0.18);
  --dg-green: #30d158; --dg-green-tint: rgba(48,209,88,0.18);
  --dg-orange: #ff9f0a; --dg-orange-tint: rgba(255,159,10,0.18);
  --dg-red: #ff453a; --dg-red-tint: rgba(255,69,58,0.18);
}
@media (prefers-color-scheme: dark) {
  .dg-root {
    --dg-bg: #000000; --dg-surface: #1c1c1e; --dg-surface-2: rgba(28,28,30,0.78);
    --dg-fill: rgba(118,118,128,0.24); --dg-fill-2: rgba(118,118,128,0.16);
    --dg-border: rgba(255,255,255,0.12); --dg-text: #f5f5f7; --dg-text-2: rgba(245,245,247,0.72);
    --dg-text-3: rgba(245,245,247,0.45);
    --dg-blue: #0a84ff; --dg-blue-tint: rgba(10,132,255,0.18);
    --dg-green: #30d158; --dg-green-tint: rgba(48,209,88,0.18);
    --dg-orange: #ff9f0a; --dg-orange-tint: rgba(255,159,10,0.18);
    --dg-red: #ff453a; --dg-red-tint: rgba(255,69,58,0.18);
  }
}
.dg-num { font-variant-numeric: tabular-nums; }
.dg-bar {
  display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 16px;
  background: var(--dg-surface-2); backdrop-filter: blur(20px) saturate(180%); -webkit-backdrop-filter: blur(20px) saturate(180%);
  border-bottom: 1px solid var(--dg-border); flex-wrap: wrap;
}
.dg-seg { display: inline-flex; padding: 2px; gap: 2px; background: var(--dg-fill); border-radius: 10px; }
.dg-seg button {
  border: 0; background: transparent; color: var(--dg-text-2); font-size: 12px; font-weight: 500;
  padding: 4px 10px; border-radius: 8px; cursor: pointer;
}
.dg-seg button[aria-selected="true"] { background: var(--dg-surface); color: var(--dg-text); box-shadow: 0 1px 3px rgba(0,0,0,0.12); }
.dg-btn {
  border: 0; border-radius: 9999px; font-size: 12px; font-weight: 500; padding: 5px 12px; cursor: pointer;
  background: var(--dg-fill); color: var(--dg-text); display: inline-flex; align-items: center; gap: 5px;
}
.dg-btn-primary { background: var(--dg-blue); color: #fff; }
.dg-btn-danger { background: var(--dg-red-tint); color: var(--dg-red); }
.dg-btn-green { background: var(--dg-green-tint); color: var(--dg-green); }
.dg-btn-orange { background: var(--dg-orange-tint); color: var(--dg-orange); }
.dg-subbar { display: flex; gap: 8px; padding: 10px 16px; border-bottom: 1px solid var(--dg-border); align-items: center; flex-wrap: wrap; }
.dg-input {
  background: var(--dg-fill); border: 1px solid transparent; border-radius: 10px;
  padding: 6px 11px; font-size: 12.5px; color: var(--dg-text); outline: none; flex: 1; min-width: 160px;
}
.dg-input:focus { background: var(--dg-surface); border-color: var(--dg-blue); box-shadow: 0 0 0 3px var(--dg-blue-tint); }
.dg-layout { flex: 1; display: flex; overflow: hidden; min-height: 0; }
.dg-layout.compact { flex-direction: column; }
.dg-sidebar {
  width: 270px; border-right: 1px solid var(--dg-border); overflow-y: auto; padding: 10px;
  display: flex; flex-direction: column; gap: 8px; flex-shrink: 0;
}
.dg-layout.compact .dg-sidebar { width: 100%; max-height: 185px; border-right: 0; border-bottom: 1px solid var(--dg-border); }
.dg-group-title { font-size: 11px; font-weight: 600; color: var(--dg-text-3); padding: 4px 6px; text-transform: uppercase; letter-spacing: 0.04em; }
.dg-file-item {
  padding: 8px 10px; border-radius: 10px; cursor: pointer; border: 1px solid transparent;
  background: var(--dg-surface); margin-bottom: 4px;
}
.dg-file-item.active { border-color: var(--dg-blue); background: var(--dg-blue-tint); }
.dg-main { flex: 1; overflow-y: auto; padding: 14px 16px; display: flex; flex-direction: column; gap: 12px; }
.dg-hunk { background: var(--dg-surface); border: 1px solid var(--dg-border); border-radius: 14px; overflow: hidden; }
.dg-hunk-head {
  display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 9px 12px;
  background: var(--dg-fill-2); border-bottom: 1px solid var(--dg-border); flex-wrap: wrap;
}
.dg-code { font-family: var(--dg-mono); font-size: 11.5px; line-height: 1.5; }
.dg-line { display: flex; padding: 1px 10px; white-space: pre-wrap; word-break: break-all; }
.dg-line.add { background: var(--dg-green-tint); }
.dg-line.del { background: var(--dg-red-tint); }
.dg-ln { width: 34px; flex-shrink: 0; color: var(--dg-text-3); user-select: none; }
.dg-badge { display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: 9999px; font-size: 11px; font-weight: 500; background: var(--dg-fill); color: var(--dg-text-2); }
.dg-badge-critical, .dg-badge-high { background: var(--dg-red-tint); color: var(--dg-red); }
.dg-badge-medium, .dg-badge-low { background: var(--dg-orange-tint); color: var(--dg-orange); }
.dg-footer {
  display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 16px;
  background: var(--dg-surface-2); backdrop-filter: blur(20px); border-top: 1px solid var(--dg-border);
}
`;

    function ensureStyle() {
      if (typeof document === "undefined" || document.getElementById(STYLE_ID)) return;
      const el = document.createElement("style");
      el.id = STYLE_ID;
      el.textContent = CSS;
      document.head.appendChild(el);
    }

    function DiffIcon({ size = 18 }) {
      return h("svg", { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.75, strokeLinecap: "round", strokeLinejoin: "round" },
        h("rect", { x: 3, y: 4, width: 8, height: 16, rx: 2 }),
        h("rect", { x: 13, y: 4, width: 8, height: 16, rx: 2 }),
        h("path", { d: "M5.5 10h3M15.5 10h3M17 8.5v3" })
      );
    }

    async function apiFetch(path, opts = {}) {
      const res = await fetch(`${API_BASE}${path}`, {
        headers: { "Content-Type": "application/json", ...(opts.headers || {}) },
        ...opts,
      });
      return res.json();
    }

    class ErrorBoundary extends React.Component {
      constructor(props) { super(props); this.state = { error: null }; }
      static getDerivedStateFromError(error) { return { error }; }
      render() {
        if (this.state.error) return h("div", { className: "dg-root", style: { padding: 16 } }, String(this.state.error.message || this.state.error));
        return this.props.children;
      }
    }

    function DiffGuardPanel({ defaultLang = "zh", compact = false, onPlaceDraft }) {
      const [lang, setLang] = useState(defaultLang);
      const t = I18N[lang] || I18N.en;
      const [scope, setScope] = useState("all");
      const [cwdInput, setCwdInput] = useState("");
      const [data, setData] = useState(null);
      const [selectedKey, setSelectedKey] = useState(null);
      const [notes, setNotes] = useState({});
      const [toast, setToast] = useState("");

      useEffect(() => { ensureStyle(); }, []);

      const refresh = useCallback(async (overrideScope = scope) => {
        try {
          const qs = new URLSearchParams({ scope: overrideScope });
          if (cwdInput.trim()) qs.set("cwd", cwdInput.trim());
          const res = await apiFetch(`/scan?${qs.toString()}`);
          if (res?.ok) {
            setData(res);
            if (!selectedKey && res.files?.length > 0) {
              setSelectedKey(res.files[0].key);
            }
          }
        } catch { /* ignore */ }
      }, [scope, cwdInput, selectedKey]);

      useEffect(() => { refresh(scope); }, [scope]);

      const groupedFiles = useMemo(() => {
        const groups = {};
        for (const f of data?.files || []) {
          if (!groups[f.group]) groups[f.group] = [];
          groups[f.group].push(f);
        }
        return Object.entries(groups);
      }, [data]);

      const activeFile = useMemo(() => {
        const list = data?.files || [];
        return list.find((f) => f.key === selectedKey) || list[0] || null;
      }, [data, selectedKey]);

      const reviews = data?.reviews || {};

      const setReview = async (itemId, status, note = "") => {
        await apiFetch("/review", { method: "POST", body: JSON.stringify({ itemId, status, note }) });
        refresh(scope);
      };

      const doRevertHunk = async (file, hunkIndex) => {
        await apiFetch("/revert-hunk", {
          method: "POST",
          body: JSON.stringify({ cwd: data?.repoRoot, path: file.path, hunkIndex, staged: file.staged }),
        });
        refresh(scope);
      };

      const doRevertFile = async (file) => {
        await apiFetch("/revert-file", {
          method: "POST",
          body: JSON.stringify({ cwd: data?.repoRoot, path: file.path, staged: file.staged, untracked: file.status === "untracked" }),
        });
        setSelectedKey(null);
        refresh(scope);
      };

      const sendFeedback = async (copyOnly = false) => {
        const res = await apiFetch("/feedback", { method: "POST", body: JSON.stringify({ cwd: data?.repoRoot, scope }) });
        const md = res?.markdown || "";
        if (!md) return;
        if (!copyOnly && onPlaceDraft) {
          const placed = await onPlaceDraft(md);
          if (placed) {
            setToast(t.sentToChat);
            setTimeout(() => setToast(""), 2500);
            return;
          }
        }
        try {
          await navigator.clipboard?.writeText?.(md);
          setToast(t.copied);
          setTimeout(() => setToast(""), 2500);
        } catch { /* ignore */ }
      };

      const fixCount = Object.values(reviews).filter((r) => r.status === "needs_fix" || r.status === "flagged").length;

      return h("div", { className: "dg-root" },
        h("div", { className: "dg-bar" },
          h("div", { style: { display: "flex", alignItems: "center", gap: 10 } },
            h("div", { style: { width: 32, height: 32, borderRadius: 9, background: "var(--dg-blue-tint)", color: "var(--dg-blue)", display: "inline-flex", alignItems: "center", justifyContent: "center" } }, h(DiffIcon, { size: 17 })),
            h("div", null,
              h("div", { style: { fontSize: 15, fontWeight: 600 } }, t.title, data?.branch ? ` · ${data.branch}` : ""),
              !compact && h("div", { style: { fontSize: 11, color: "var(--dg-text-2)" } }, t.subtitle)
            )
          ),
          h("div", { style: { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" } },
            h("div", { className: "dg-seg", role: "tablist" },
              ["all", "unstaged", "staged"].map((s) =>
                h("button", { key: s, "aria-selected": String(scope === s), onClick: () => setScope(s) }, t[s])
              )
            ),
            h("button", { className: "dg-btn", onClick: () => setLang(lang === "zh" ? "en" : "zh") }, lang === "zh" ? "EN" : "中文"),
            h("button", { className: "dg-btn", onClick: () => refresh(scope) }, t.refresh)
          )
        ),
        h("div", { className: "dg-subbar" },
          h("input", { className: "dg-input", value: cwdInput, onChange: (e) => setCwdInput(e.target.value), placeholder: t.cwdPlaceholder }),
          h("button", { className: "dg-btn dg-btn-primary", onClick: () => refresh(scope) }, t.scan),
          h("span", { className: "dg-badge dg-num" }, `${t.files}: ${data?.summary?.files ?? 0}`),
          h("span", { className: "dg-badge dg-num", style: { color: "var(--dg-green)" } }, `+${data?.summary?.additions ?? 0}`),
          h("span", { className: "dg-badge dg-num", style: { color: "var(--dg-red)" } }, `-${data?.summary?.deletions ?? 0}`),
          h("span", { className: `dg-badge dg-num ${(data?.summary?.signals ?? 0) > 0 ? "dg-badge-high" : ""}` }, `${t.signals}: ${data?.summary?.signals ?? 0}`)
        ),
        data?.notGitRepo
          ? h("div", { className: "dg-main" }, h("div", { className: "dg-hunk", style: { padding: 24, textAlign: "center", color: "var(--dg-text-2)" } }, t.notGit))
          : (data?.files || []).length === 0
            ? h("div", { className: "dg-main" }, h("div", { className: "dg-hunk", style: { padding: 24, textAlign: "center", color: "var(--dg-text-2)" } }, t.noChanges))
            : h("div", { className: `dg-layout ${compact ? "compact" : ""}` },
                h("div", { className: "dg-sidebar" },
                  groupedFiles.map(([group, files]) =>
                    h("div", { key: group },
                      h("div", { className: "dg-group-title" }, group),
                      files.map((f) => {
                        const rev = reviews[f.key];
                        return h("div", {
                          key: f.key,
                          className: `dg-file-item ${activeFile?.key === f.key ? "active" : ""}`,
                          onClick: () => setSelectedKey(f.key),
                        },
                          h("div", { style: { fontFamily: "var(--dg-mono)", fontSize: 12, fontWeight: 600, wordBreak: "break-all" } }, f.path),
                          h("div", { className: "dg-num", style: { display: "flex", gap: 6, marginTop: 4, flexWrap: "wrap", fontSize: 11 } },
                            h("span", { style: { color: "var(--dg-green)" } }, `+${f.additions}`),
                            h("span", { style: { color: "var(--dg-red)" } }, `-${f.deletions}`),
                            f.signals.map((sig) => h("span", { key: sig.id, className: `dg-badge dg-badge-${sig.severity}` }, sig.label?.[lang] || sig.id)),
                            rev?.status === "approved" && h("span", { className: "dg-badge", style: { color: "var(--dg-green)" } }, t.approvedTag),
                            rev?.status === "needs_fix" && h("span", { className: "dg-badge dg-badge-high" }, t.needsFixTag)
                          )
                        );
                      })
                    )
                  )
                ),
                h("div", { className: "dg-main" },
                  activeFile && h(React.Fragment, null,
                    h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" } },
                      h("div", { style: { fontFamily: "var(--dg-mono)", fontSize: 13, fontWeight: 600 } }, activeFile.path),
                      h("div", { style: { display: "flex", gap: 6 } },
                        h("button", { className: "dg-btn dg-btn-green", onClick: () => setReview(activeFile.key, "approved") }, t.approve),
                        h("button", { className: "dg-btn dg-btn-danger", onClick: () => doRevertFile(activeFile) }, t.revertFile)
                      )
                    ),
                    activeFile.hunks.map((hk) => {
                      const hRev = reviews[hk.id];
                      return h("div", { key: hk.id, className: "dg-hunk" },
                        h("div", { className: "dg-hunk-head" },
                          h("span", { className: "dg-code dg-num", style: { color: "var(--dg-text-2)" } }, hk.header),
                          h("div", { style: { display: "flex", gap: 6, flexWrap: "wrap" } },
                            h("button", { className: "dg-btn dg-btn-green", onClick: () => setReview(hk.id, "approved") }, t.approve),
                            h("button", { className: "dg-btn dg-btn-orange", onClick: () => setReview(hk.id, "needs_fix", notes[hk.id] || "") }, t.needsFix),
                            !activeFile.status.startsWith("untracked") && h("button", { className: "dg-btn dg-btn-danger", onClick: () => doRevertHunk(activeFile, hk.index) }, t.revertHunk)
                          )
                        ),
                        h("div", { style: { padding: "6px 10px", borderBottom: "1px solid var(--dg-border)", display: "flex", gap: 6 } },
                          h("input", {
                            className: "dg-input",
                            value: notes[hk.id] ?? hRev?.note ?? "",
                            onChange: (e) => setNotes((prev) => ({ ...prev, [hk.id]: e.target.value })),
                            placeholder: t.notePlaceholder,
                          })
                        ),
                        h("div", { className: "dg-code" },
                          hk.lines.map((ln, i) =>
                            h("div", { key: i, className: `dg-line ${ln.type === "add" ? "add" : ln.type === "del" ? "del" : ""}` },
                              h("span", { className: "dg-ln dg-num" }, ln.oldLine ?? ln.newLine ?? ""),
                              h("span", null, `${ln.type === "add" ? "+" : ln.type === "del" ? "-" : " "} ${ln.text}`)
                            )
                          )
                        )
                      );
                    })
                  )
                )
              ),
        h("div", { className: "dg-footer" },
          h("div", { className: "dg-num", style: { fontSize: 12, color: "var(--dg-text-2)" } },
            toast || `${t.needsFixTag}: ${fixCount}`
          ),
          h("div", { style: { display: "flex", gap: 8 } },
            h("button", { className: "dg-btn", disabled: fixCount === 0, onClick: () => sendFeedback(true) }, t.copyFeedback),
            h("button", { className: "dg-btn dg-btn-primary", disabled: fixCount === 0, onClick: () => sendFeedback(false) }, `${t.sendToChat} (${fixCount})`)
          )
        )
      );
    }

    function apply(ctx) {
      const lang = String(ctx?.locale?.current || (typeof navigator !== "undefined" ? navigator.language : "zh")).toLowerCase().startsWith("zh") ? "zh" : "en";
      const onPlaceDraft = async (prompt) => {
        try {
          const conv = ctx.conversation;
          const sessions = ctx.sessions;
          const activeId = ctx.uiWorkspace?.activeSessionId;
          const binding = activeId && sessions?.binding?.(activeId);
          if (binding && conv?.input?.requestDraftInitialization) {
            conv.input.requestDraftInitialization(binding, { prompt, whenDraftExists: "append" });
            return true;
          }
        } catch { /* ignore */ }
        return false;
      };
      const wrap = (compact) => () => h(ErrorBoundary, null, h(DiffGuardPanel, { defaultLang: lang, compact, onPlaceDraft }));

      try {
        ctx.slots?.inject?.("main", function* () {
          yield ctx.slots.register({ name: "main", key: PANEL_ID }, wrap(false));
        });
        ctx.slots?.inject?.("sidebar.panellist", () =>
          ctx.slots.register({ name: "sidebar.panellist", id: PANEL_ID, order: 41, label: () => "DiffGuard" }, () => h(DiffIcon, { size: 18 }))
        );
      } catch { /* ignore */ }

      try {
        ctx.effect?.(() =>
          ctx.sidebarRightTabs?.register?.({
            id: SIDE_ID,
            kind: SIDE_ID,
            priority: "extension",
            title: () => "DiffGuard",
            guide: [{ id: "diffguard", order: 31, title: () => "DiffGuard", description: () => "AI Code Review & Hunk Revert" }],
          }), "dsh-diff-guard: side tab"
        );
        ctx.slots?.inject?.("sidebar.right.pane.tab", () =>
          ctx.slots.register({ name: "sidebar.right.pane.tab", key: SIDE_ID }, wrap(true))
        );
        ctx.slots?.inject?.("conversation.session.header.utilities", () =>
          ctx.slots.register({ name: "conversation.session.header.utilities", id: "dsh-diff-guard-hdr", order: 13 }, () =>
            h("button", {
              title: "Open DiffGuard",
              onClick: () => ctx.sidebarRight?.open?.({ kind: SIDE_ID }) || ctx.layout?.openPanel?.(PANEL_ID),
              style: { border: 0, background: "transparent", cursor: "pointer", padding: 6, color: "inherit", display: "inline-flex", alignItems: "center" },
            }, h(DiffIcon, { size: 16 }))
          )
        );
      } catch { /* ignore */ }
    }

    return { apply, inject: ["slots", "locale", "sidebarRightTabs", "sidebarRight", "layout", "sessions", "conversation", "uiWorkspace"] };
  },
});
