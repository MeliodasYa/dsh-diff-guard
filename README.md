# dsh-diff-guard

<p align="center">
  <img src="./assets/icon-180.png" width="96" height="96" alt="dsh-diff-guard icon" />
</p>

<h3 align="center">AI Code Review &amp; Anti-Silent-Edit Workbench for DeepSeek Harness (DSH)</h3>

<p align="center">
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/DSH-Plugin-0071E3.svg" alt="DSH Plugin" />
  <img src="https://img.shields.io/badge/dependencies-0-34C759.svg" alt="Zero Dependencies" />
  <img src="https://img.shields.io/badge/LLM_overhead-0_tokens-34C759.svg" alt="Zero LLM Overhead" />
</p>

<p align="center">
  <img src="./assets/preview.svg" alt="dsh-diff-guard review workbench preview" width="100%" />
</p>

---

## English

**`dsh-diff-guard`** gives you a fast, local-only code review cockpit inside **DeepSeek Harness (DSH)** so you can catch silent AI regressions before committing:

- **Module-Clustered Diffs**: Automatically tracks the active session's Git workspace, separates `Unstaged`, `Staged`, and `Untracked` changes, and groups files by module.
- **Zero-Token AI Regression Detector**: Static heuristics flag 6 common AI coding pitfalls with **0 LLM tokens**:
  1. `weakened-tests` — added `.skip()` / removed assertions
  2. `unfinished-stub` — `TODO` / `FIXME` / empty `catch {}`
  3. `debug-leftover` — `console.log` / `debugger` / `pdb.set_trace`
  4. `sensitive-config` — `.env`, workflow, or lockfile edits
  5. `large-deletion` — unexpected large net deletions
  6. `secret-pattern` — potential hardcoded credentials in added lines
- **Surgical Hunk-Level Revert**: Reject and revert a single hunk (`git apply -R --unidiff-zero`) without throwing away the good edits in the same file, or revert an entire file cleanly.
- **One-Click Feedback to Chat**: Mark hunks as `Approved` or `Needs Fix` with review notes, then drop the formatted line-range checklist directly into your DSH chat draft.

### Installation

```bash
dsh plugin --profile web add github:MeliodasYa/dsh-diff-guard
```

**Or tell your DSH assistant:**
> Install the plugin `github:MeliodasYa/dsh-diff-guard` into my current profile.

### Architecture

| Component | Path / Endpoint | Description |
| :--- | :--- | :--- |
| Host Plugin | `index.mjs` | Tracks active `cwd` on `agent/pre-step`, mounts `/dsh-diff-guard/api` |
| Git Runner | `server/git.mjs` | Safe `execFile("git", ...)` wrapper with repository path-traversal boundary checks |
| Static Analyzer | `server/analyzer.mjs` | Unified diff parser, module grouper, and 6-signal AI regression detector |
| Revert Engine | `server/revert.mjs` | Single-hunk patch builder (`git apply -R`) and whole-file revert |
| HTTP API | `/dsh-diff-guard/api/*` | Owner-authenticated `GET /scan`, `POST /review`, `/revert-file`, `/revert-hunk`, `/feedback` |
| Client UI | `client.js` | Full-page & right-sidebar Apple HIG workbench (`All`/`Unstaged`/`Staged`, EN/中文) |

---

## 简体中文

**`dsh-diff-guard`** 是专为 **DeepSeek Harness (DSH)** 打造的 **AI 编程审查与防“偷改”工作台**：

- **按模块聚类 Diff**：自动跟随当前会话工作区，清晰区分未暂存、已暂存与新建未跟踪文件，按目录模块收拢查看。
- **零 Token 静默退化嗅探**：纯静态规则即时标出 AI 改代码最容易暗坑的 6 类问题（跳过测试/删断言、`TODO`/空 `catch {}`、残留 `console.log`、敏感配置篡改、大段删代码、硬编码密钥）。
- **逐 Hunk 精细回退**：同一个文件里 AI 改对了一半、改坏了另一半？直接点 **撤销此块（Revert Hunk）** 精准还原那几行，不影响其余有效改动。
- **一键打回重改**：对问题代码段标注 `打回重改` 与批注，点击底部 **发送修改清单到对话**，自动生成带精确行号的反馈写入聊天草稿框。

### 安装方式

```bash
dsh plugin --profile web add github:MeliodasYa/dsh-diff-guard
```

### 本地验证

```bash
npm run check
```

## License

MIT © 2026 MeliodasYa
