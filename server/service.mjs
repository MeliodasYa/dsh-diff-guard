/**
 * DiffGuard HTTP API & review persistence service.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { readJsonBody, sendJson } from "./auth.mjs";
import { collectGitSnapshot, resolveRepoRoot } from "./git.mjs";
import { buildDiffAnalysis } from "./analyzer.mjs";
import { revertFile, revertHunk } from "./revert.mjs";

export function resolveDataDir(customDir) {
  if (customDir) return customDir;
  const dshHome = process.env.DSH_HOME || path.join(os.homedir(), ".dsh");
  return path.join(dshHome, "dsh-diff-guard");
}

export function createDiffGuardService({ ctx, dataDir } = {}) {
  const dir = resolveDataDir(dataDir);
  fs.mkdirSync(dir, { recursive: true });
  const reviewsPath = path.join(dir, "reviews.json");
  let activeCwd = process.cwd();

  function setActiveCwd(cwd) {
    if (cwd && typeof cwd === "string" && fs.existsSync(cwd)) {
      activeCwd = cwd;
    }
  }

  function loadReviews() {
    try {
      if (fs.existsSync(reviewsPath)) {
        return JSON.parse(fs.readFileSync(reviewsPath, "utf8"));
      }
    } catch {
      /* ignore */
    }
    return {};
  }

  function saveReviews(data) {
    fs.writeFileSync(reviewsPath, JSON.stringify(data, null, 2), "utf8");
  }

  function formatFeedbackMarkdown(analysis, reviews) {
    const items = [];
    for (const file of analysis.files) {
      const fRev = reviews[file.key];
      if (fRev?.status === "needs_fix" || fRev?.status === "flagged") {
        items.push(`- **${file.path}**: ${fRev.note || "Please review and fix changes in this file."}`);
      }
      for (const hunk of file.hunks) {
        const hRev = reviews[hunk.id];
        if (hRev?.status === "needs_fix" || hRev?.status === "flagged") {
          items.push(`- **${file.path} (L${hunk.newStart}-${hunk.newStart + hunk.newLines})**: ${hRev.note || "Please revise this hunk."}`);
        }
      }
    }
    if (items.length === 0) return "";
    return `Please address the following DiffGuard code review items:\n\n${items.join("\n")}`;
  }

  async function handleHttp(req, res, { route, url, method }) {
    if (method === "GET" && (route === "/scan" || route === "/")) {
      const requestedCwd = url.searchParams.get("cwd") || activeCwd;
      const scope = url.searchParams.get("scope") || "all";
      try {
        const repoRoot = await resolveRepoRoot(requestedCwd);
        const snap = await collectGitSnapshot(repoRoot, scope);
        const analysis = buildDiffAnalysis(snap);
        const reviews = loadReviews();
        sendJson(res, 200, { ok: true, ...analysis, reviews });
      } catch (err) {
        sendJson(res, 200, {
          ok: true,
          notGitRepo: true,
          cwd: requestedCwd,
          error: String(err?.message || err),
          summary: { files: 0, additions: 0, deletions: 0, signals: 0 },
          files: [],
          reviews: loadReviews(),
        });
      }
      return;
    }

    if (method === "POST" && route === "/review") {
      const body = await readJsonBody(req);
      if (!body.itemId || !["pending", "approved", "needs_fix", "flagged"].includes(body.status)) {
        sendJson(res, 400, { ok: false, error: "invalid-review-payload" });
        return;
      }
      const reviews = loadReviews();
      if (body.status === "pending" && !body.note) {
        delete reviews[body.itemId];
      } else {
        reviews[body.itemId] = {
          status: body.status,
          note: String(body.note || "").slice(0, 500),
          updatedAt: Date.now(),
        };
      }
      saveReviews(reviews);
      sendJson(res, 200, { ok: true, reviews });
      return;
    }

    if (method === "POST" && route === "/revert-file") {
      const body = await readJsonBody(req);
      const repoRoot = await resolveRepoRoot(body.cwd || activeCwd);
      const result = await revertFile(repoRoot, body.path, {
        staged: Boolean(body.staged),
        untracked: Boolean(body.untracked),
      });
      sendJson(res, 200, result);
      return;
    }

    if (method === "POST" && route === "/revert-hunk") {
      const body = await readJsonBody(req);
      const repoRoot = await resolveRepoRoot(body.cwd || activeCwd);
      const result = await revertHunk(repoRoot, body.path, body.hunkIndex, {
        staged: Boolean(body.staged),
      });
      sendJson(res, 200, result);
      return;
    }

    if (method === "POST" && route === "/feedback") {
      const body = await readJsonBody(req);
      const repoRoot = await resolveRepoRoot(body.cwd || activeCwd);
      const snap = await collectGitSnapshot(repoRoot, body.scope || "all");
      const analysis = buildDiffAnalysis(snap);
      const markdown = formatFeedbackMarkdown(analysis, loadReviews());
      sendJson(res, 200, { ok: true, markdown });
      return;
    }

    sendJson(res, 404, { ok: false, error: "not-found", route });
  }

  return {
    dataDir: dir,
    setActiveCwd,
    handleHttp,
    formatFeedbackMarkdown,
  };
}
