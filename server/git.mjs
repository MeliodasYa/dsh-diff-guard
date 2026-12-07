/**
 * Safe Git runner using execFile (no shell interpolation) and path boundary checks.
 */
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import path from "node:path";

const execFileAsync = promisify(execFile);

export async function runGit(cwd, args, { maxBuffer = 8 * 1024 * 1024 } = {}) {
  const { stdout, stderr } = await execFileAsync("git", args, {
    cwd,
    maxBuffer,
    windowsHide: true,
    encoding: "utf8",
  });
  return { stdout: stdout || "", stderr: stderr || "" };
}

export async function runGitWithStdin(cwd, args, inputText) {
  return new Promise((resolve, reject) => {
    const child = spawn("git", args, { cwd, windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => { stdout += d.toString("utf8"); });
    child.stderr.on("data", (d) => { stderr += d.toString("utf8"); });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve({ stdout, stderr });
      else reject(new Error(stderr.trim() || `git exited with code ${code}`));
    });
    child.stdin.write(inputText, "utf8");
    child.stdin.end();
  });
}

export async function resolveRepoRoot(candidatePath) {
  const target = candidatePath && fs.existsSync(candidatePath) ? candidatePath : process.cwd();
  const stat = fs.statSync(target);
  const cwd = stat.isDirectory() ? target : path.dirname(target);
  const { stdout } = await runGit(cwd, ["rev-parse", "--show-toplevel"]);
  return path.normalize(stdout.trim());
}

export function assertInsideRepo(repoRoot, relPath) {
  const cleanRel = String(relPath || "").replace(/\\/g, "/").replace(/^\/+/, "");
  if (!cleanRel || cleanRel.includes("\0")) throw new Error("Invalid relative path");
  const abs = path.resolve(repoRoot, cleanRel);
  const rootWithSep = repoRoot.endsWith(path.sep) ? repoRoot : repoRoot + path.sep;
  if (abs !== repoRoot && !abs.startsWith(rootWithSep)) {
    throw new Error("Path escapes repository root");
  }
  return { cleanRel, abs };
}

export async function collectGitSnapshot(repoRoot, scope = "all") {
  const { stdout: branchOut } = await runGit(repoRoot, ["rev-parse", "--abbrev-ref", "HEAD"]).catch(() => ({ stdout: "HEAD" }));
  const { stdout: statusOut } = await runGit(repoRoot, ["status", "--porcelain=v1", "-uall"]);
  const untracked = [];
  const statusMap = new Map();

  for (const line of statusOut.split(/\r?\n/)) {
    if (!line || line.length < 4) continue;
    const xy = line.slice(0, 2);
    let filePath = line.slice(3).trim();
    if (filePath.includes(" -> ")) filePath = filePath.split(" -> ").pop().trim();
    if (filePath.startsWith('"') && filePath.endsWith('"')) {
      filePath = filePath.slice(1, -1);
    }
    statusMap.set(filePath, xy);
    if (xy === "??") untracked.push(filePath);
  }

  let unstagedDiff = "";
  let stagedDiff = "";
  if (scope === "all" || scope === "unstaged") {
    ({ stdout: unstagedDiff } = await runGit(repoRoot, ["diff", "--no-color", "--unified=3"]));
  }
  if (scope === "all" || scope === "staged") {
    ({ stdout: stagedDiff } = await runGit(repoRoot, ["diff", "--cached", "--no-color", "--unified=3"]));
  }

  const untrackedFiles = [];
  if (scope === "all" || scope === "unstaged") {
    for (const rel of untracked.slice(0, 40)) {
      try {
        const { abs } = assertInsideRepo(repoRoot, rel);
        const st = fs.statSync(abs);
        if (st.isFile() && st.size <= 256 * 1024) {
          const buf = fs.readFileSync(abs);
          if (!buf.includes(0)) {
            untrackedFiles.push({ path: rel, content: buf.toString("utf8") });
          }
        }
      } catch {
        /* skip unreadable */
      }
    }
  }

  return {
    repoRoot,
    branch: branchOut.trim() || "HEAD",
    statusMap,
    unstagedDiff,
    stagedDiff,
    untrackedFiles,
  };
}
