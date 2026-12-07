import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

import plugin, { apply } from "../index.mjs";
import { ownerAdmission } from "../server/auth.mjs";
import { collectGitSnapshot } from "../server/git.mjs";
import { buildDiffAnalysis } from "../server/analyzer.mjs";
import { revertFile, revertHunk } from "../server/revert.mjs";
import { createDiffGuardService } from "../server/service.mjs";

function initTempGitRepo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dg-repo-"));
  execFileSync("git", ["init"], { cwd: dir });
  execFileSync("git", ["config", "user.name", "MeliodasYa"], { cwd: dir });
  execFileSync("git", ["config", "user.email", "361158042+MeliodasYa@users.noreply.github.com"], { cwd: dir });

  fs.mkdirSync(path.join(dir, "src"), { recursive: true });
  fs.mkdirSync(path.join(dir, "tests"), { recursive: true });
  fs.writeFileSync(path.join(dir, "src", "math.js"), [
    "export function add(a, b) {",
    "  return a + b;",
    "}",
    "",
    "export function mul(a, b) {",
    "  return a * b;",
    "}",
    "",
    "export function sub(a, b) {",
    "  return a - b;",
    "}",
    "",
    "export function div(a, b) {",
    "  if (b === 0) throw new Error('zero');",
    "  return a / b;",
    "}",
    "",
  ].join("\n"), "utf8");
  fs.writeFileSync(path.join(dir, "tests", "math.test.js"), "test('ok', () => { assert.equal(1, 1); });\n", "utf8");
  execFileSync("git", ["add", "."], { cwd: dir });
  execFileSync("git", ["commit", "-m", "init"], { cwd: dir });
  return dir;
}

test("analyzer detects AI silent-edit signals and clusters files by module", async () => {
  const repo = initTempGitRepo();
  fs.writeFileSync(path.join(repo, "src", "math.js"), [
    "export function add(a, b) {",
    "  console.log('debug');",
    "  return a + b;",
    "}",
    "",
    "export function mul(a, b) {",
    "  return a * b;",
    "}",
    "",
    "export function sub(a, b) {",
    "  return a - b;",
    "}",
    "",
    "export function div(a, b) {",
    "  try { return a / b; } catch {}",
    "}",
    "",
  ].join("\n"), "utf8");
  fs.writeFileSync(path.join(repo, "tests", "math.test.js"), "test.skip('ok', () => {});\n", "utf8");

  const snap = await collectGitSnapshot(repo, "all");
  const analysis = buildDiffAnalysis(snap);

  assert.equal(analysis.summary.files, 2);
  const mathFile = analysis.files.find((f) => f.path === "src/math.js");
  assert.equal(mathFile.group, "src/math.js");
  assert.equal(mathFile.hunks.length, 2);
  assert.ok(mathFile.signals.some((s) => s.id === "debug-leftover"));
  assert.ok(mathFile.signals.some((s) => s.id === "unfinished-stub"));

  const testFile = analysis.files.find((f) => f.path === "tests/math.test.js");
  assert.ok(testFile.signals.some((s) => s.id === "weakened-tests"));
});

test("revertHunk surgically reverts only target hunk while keeping other hunks intact", async () => {
  const repo = initTempGitRepo();
  const mathPath = path.join(repo, "src", "math.js");
  fs.writeFileSync(mathPath, [
    "export function add(a, b) {",
    "  console.log('keep me');",
    "  return a + b;",
    "}",
    "",
    "export function mul(a, b) {",
    "  return a * b;",
    "}",
    "",
    "export function sub(a, b) {",
    "  return a - b;",
    "}",
    "",
    "export function div(a, b) {",
    "  return a / b;",
    "}",
    "",
  ].join("\n"), "utf8");

  // Revert hunk 1 (div), keeping hunk 0 (add console.log)
  const r1 = await revertHunk(repo, "src/math.js", 1);
  assert.equal(r1.ok, true);
  const afterHunkRevert = fs.readFileSync(mathPath, "utf8");
  assert.ok(afterHunkRevert.includes("console.log('keep me')"));
  assert.ok(afterHunkRevert.includes("if (b === 0) throw new Error('zero');"));

  // Revert whole file
  const r2 = await revertFile(repo, "src/math.js");
  assert.equal(r2.ok, true);
  assert.ok(!fs.readFileSync(mathPath, "utf8").includes("console.log('keep me')"));
});

test("ownerAdmission, Cordis lifecycle, and feedback formatting", () => {
  assert.equal(ownerAdmission(null, {}, { principal: { kind: "owner" } }).ok, true);
  assert.equal(ownerAdmission(null, {}, { principal: { kind: "other" } }).status, 403);

  const svc = createDiffGuardService({ dataDir: fs.mkdtempSync(path.join(os.tmpdir(), "dg-data-")) });
  const md = svc.formatFeedbackMarkdown(
    {
      files: [
        {
          key: "unstaged:src/a.js",
          path: "src/a.js",
          hunks: [{ id: "u:src/a.js#0", newStart: 10, newLines: 4 }],
        },
      ],
    },
    { "u:src/a.js#0": { status: "needs_fix", note: "Restore null check" } },
  );
  assert.ok(md.includes("**src/a.js (L10-14)**: Restore null check"));

  let preStepFn = null;
  apply({
    on(ev, fn) { if (ev === "agent/pre-step") preStepFn = fn; },
    inject() {},
  });
  assert.equal(plugin.name, "dsh-diff-guard");
  assert.ok(preStepFn);
});

test("client.js loads cleanly in mock __ModuleLoader__", () => {
  let loaded = null;
  globalThis.window = { __ModuleLoader__: { load(def) { loaded = def; } } };
  new Function(fs.readFileSync(path.resolve(import.meta.dirname, "../client.js"), "utf8"))();
  assert.equal(loaded.id, "dsh-diff-guard");
  const fakeReact = {
    Component: class {},
    Fragment: Symbol("Fragment"),
    createElement: () => ({}),
    useState: (v) => [v, () => {}],
    useEffect: () => {},
    useCallback: (f) => f,
    useMemo: (f) => f(),
  };
  const mod = loaded.factory(() => fakeReact);
  const slots = [];
  mod.apply({
    locale: { current: "en" },
    slots: { inject: (n, fn) => { slots.push(n); fn(); }, register: () => ({}) },
    sidebarRightTabs: { register: () => ({}) },
    effect: (fn) => fn(),
  });
  assert.ok(slots.includes("main"));
  delete globalThis.window;
});
