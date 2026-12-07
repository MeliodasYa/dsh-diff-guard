/**
 * File-level and hunk-level surgical revert helpers.
 */
import fs from "node:fs";
import { assertInsideRepo, collectGitSnapshot, runGit, runGitWithStdin } from "./git.mjs";
import { parseUnifiedDiff } from "./analyzer.mjs";

export function buildSingleHunkPatch(file, hunkIndex) {
  const hunk = file?.hunks?.[hunkIndex];
  if (!hunk) throw new Error("Hunk not found");

  const headerLines = (file.headerLines || []).filter(
    (l) => l.startsWith("diff --git ") || l.startsWith("--- ") || l.startsWith("+++ "),
  );
  if (!headerLines.some((l) => l.startsWith("--- "))) {
    headerLines.push(`--- a/${file.path}`);
  }
  if (!headerLines.some((l) => l.startsWith("+++ "))) {
    headerLines.push(`+++ b/${file.path}`);
  }

  const body = hunk.lines.map((l) => {
    if (l.type === "meta") return l.text;
    if (l.type === "add") return `+${l.text}`;
    if (l.type === "del") return `-${l.text}`;
    return ` ${l.text}`;
  });

  return `${headerLines.join("\n")}\n${hunk.header}\n${body.join("\n")}\n`;
}

export async function revertFile(repoRoot, relPath, { staged = false, untracked = false } = {}) {
  const { cleanRel, abs } = assertInsideRepo(repoRoot, relPath);
  if (untracked) {
    if (fs.existsSync(abs)) fs.unlinkSync(abs);
    return { ok: true, action: "removed-untracked", path: cleanRel };
  }
  if (staged) {
    await runGit(repoRoot, ["reset", "HEAD", "--", cleanRel]);
  }
  await runGit(repoRoot, ["checkout", "--", cleanRel]);
  return { ok: true, action: "reverted-file", path: cleanRel };
}

export async function revertHunk(repoRoot, relPath, hunkIndex, { staged = false } = {}) {
  const { cleanRel } = assertInsideRepo(repoRoot, relPath);
  const snap = await collectGitSnapshot(repoRoot, staged ? "staged" : "unstaged");
  const parsed = parseUnifiedDiff(staged ? snap.stagedDiff : snap.unstagedDiff, staged);
  const target = parsed.find((f) => f.path === cleanRel);
  if (!target) throw new Error(`No diff found for ${cleanRel}`);

  const patch = buildSingleHunkPatch(target, Number(hunkIndex));
  const args = staged
    ? ["apply", "-R", "--cached", "--unidiff-zero", "-"]
    : ["apply", "-R", "--unidiff-zero", "-"];
  await runGitWithStdin(repoRoot, args, patch);
  return { ok: true, action: "reverted-hunk", path: cleanRel, hunkIndex: Number(hunkIndex) };
}
