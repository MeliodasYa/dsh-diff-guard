/**
 * Pure static unified diff parser, module grouper, and AI silent-edit signal detector.
 * Zero LLM tokens consumed.
 */

export function classifyGroup(relPath) {
  const clean = String(relPath || "").replace(/\\/g, "/");
  const parts = clean.split("/");
  if (parts.length === 1) return "root";
  if (parts[0] === "src" || parts[0] === "packages" || parts[0] === "apps") {
    return parts.length >= 2 ? `${parts[0]}/${parts[1]}` : parts[0];
  }
  return parts[0];
}

export function parseUnifiedDiff(diffText, staged = false) {
  const files = [];
  const lines = String(diffText || "").replace(/\r\n/g, "\n").split("\n");
  let currentFile = null;
  let currentHunk = null;
  let oldLine = 0;
  let newLine = 0;

  const flushHunk = () => {
    if (currentHunk && currentFile) {
      currentFile.hunks.push(currentHunk);
      currentHunk = null;
    }
  };
  const flushFile = () => {
    flushHunk();
    if (currentFile) {
      files.push(currentFile);
      currentFile = null;
    }
  };

  for (const line of lines) {
    if (line.startsWith("diff --git ")) {
      flushFile();
      const match = /^diff --git a\/(.+?) b\/(.+)$/.exec(line);
      const filePath = match ? match[2] : line.slice(11).trim();
      currentFile = {
        path: filePath,
        staged,
        status: "modified",
        group: classifyGroup(filePath),
        headerLines: [line],
        additions: 0,
        deletions: 0,
        hunks: [],
        signals: [],
      };
      continue;
    }

    if (!currentFile) continue;

    if (!currentHunk && (line.startsWith("index ") || line.startsWith("--- ") || line.startsWith("+++ ") || line.startsWith("new file ") || line.startsWith("deleted file ") || line.startsWith("rename "))) {
      currentFile.headerLines.push(line);
      if (line.startsWith("new file mode")) currentFile.status = "added";
      else if (line.startsWith("deleted file mode")) currentFile.status = "deleted";
      else if (line.startsWith("rename ")) currentFile.status = "renamed";
      continue;
    }

    const hunkMatch = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@(.*)$/.exec(line);
    if (hunkMatch) {
      flushHunk();
      oldLine = Number(hunkMatch[1]);
      newLine = Number(hunkMatch[3]);
      currentHunk = {
        index: currentFile.hunks.length,
        id: `${staged ? "s" : "u"}:${currentFile.path}#${currentFile.hunks.length}`,
        header: line,
        oldStart: oldLine,
        oldLines: Number(hunkMatch[2] ?? 1),
        newStart: newLine,
        newLines: Number(hunkMatch[4] ?? 1),
        lines: [],
      };
      continue;
    }

    if (!currentHunk) continue;
    if (line.startsWith("\\ No newline at end of file")) {
      currentHunk.lines.push({ type: "meta", oldLine: null, newLine: null, text: line });
      continue;
    }

    if (line.startsWith("+")) {
      currentFile.additions++;
      currentHunk.lines.push({ type: "add", oldLine: null, newLine: newLine++, text: line.slice(1), raw: line });
    } else if (line.startsWith("-")) {
      currentFile.deletions++;
      currentHunk.lines.push({ type: "del", oldLine: oldLine++, newLine: null, text: line.slice(1), raw: line });
    } else if (line.startsWith(" ") || line === "") {
      currentHunk.lines.push({
        type: "ctx",
        oldLine: oldLine++,
        newLine: newLine++,
        text: line.startsWith(" ") ? line.slice(1) : "",
        raw: line.startsWith(" ") ? line : " ",
      });
    }
  }
  flushFile();
  return files;
}

export function detectSignals(file) {
  const signals = [];
  const added = [];
  const deleted = [];
  for (const h of file.hunks) {
    for (const l of h.lines) {
      if (l.type === "add") added.push({ line: l.newLine, text: l.text });
      else if (l.type === "del") deleted.push({ line: l.oldLine, text: l.text });
    }
  }

  // 1. Weakened tests / skipped assertions
  const skippedTest = added.find((l) => /\b(?:it|test|describe)\.skip\s*\(|\bx(?:it|test|describe)\s*\(|@pytest\.mark\.skip|@unittest\.skip/.test(l.text));
  const removedAsserts = deleted.filter((l) => /\b(?:assert(?:\.\w+)?|expect\(|should\.)/.test(l.text)).length;
  const addedAsserts = added.filter((l) => /\b(?:assert(?:\.\w+)?|expect\(|should\.)/.test(l.text)).length;
  if (skippedTest || (removedAsserts > addedAsserts && removedAsserts >= 2)) {
    signals.push({
      id: "weakened-tests",
      severity: "high",
      label: { en: "Weakened / Skipped Tests", zh: "测试断言被削弱或跳过" },
      line: skippedTest?.line || null,
    });
  }

  // 2. Unfinished stubs / silent empty catch
  const stub = added.find((l) => /\b(?:TODO|FIXME|XXX|NOT\s+IMPLEMENTED)\b|throw\s+new\s+Error\(["']not\s+implemented/i.test(l.text) || /catch\s*(?:\([^)]*\))?\s*\{\s*\}/.test(l.text));
  if (stub) {
    signals.push({
      id: "unfinished-stub",
      severity: "medium",
      label: { en: "Unfinished Stub / Empty Catch", zh: "遗留占位 TODO 或空 catch 吞错" },
      line: stub.line,
    });
  }

  // 3. Debug leftovers
  const dbg = added.find((l) => /\b(?:console\.(?:log|debug)|debugger|pdb\.set_trace|breakpoint\()\b/.test(l.text));
  if (dbg) {
    signals.push({
      id: "debug-leftover",
      severity: "low",
      label: { en: "Debug Leftover", zh: "调试语句残留" },
      line: dbg.line,
    });
  }

  // 4. Sensitive config or workflow edits
  if (/(?:^|\/)(?:\.env(?:\.|$)|\.github\/workflows\/|package\.json$|pnpm-lock\.yaml$|Dockerfile$|tsconfig\.json$)/.test(file.path)) {
    signals.push({
      id: "sensitive-config",
      severity: "medium",
      label: { en: "Sensitive Config / Manifest", zh: "敏感配置或构建清单变更" },
      line: null,
    });
  }

  // 5. Large silent deletion
  if (file.deletions >= 40 && file.deletions > file.additions * 2) {
    signals.push({
      id: "large-deletion",
      severity: "high",
      label: { en: `Large Deletion (-${file.deletions})`, zh: `大段代码删减 (-${file.deletions})` },
      line: null,
    });
  }

  // 6. Hardcoded secret token pattern in added lines
  const secret = added.find((l) => /\b(?:AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{30,}|sk-[A-Za-z0-9_-]{20,})\b/.test(l.text));
  if (secret) {
    signals.push({
      id: "secret-pattern",
      severity: "critical",
      label: { en: "Potential Hardcoded Secret", zh: "疑似硬编码密钥" },
      line: secret.line,
    });
  }

  return signals;
}

export function buildDiffAnalysis(snapshot) {
  const unstagedFiles = parseUnifiedDiff(snapshot.unstagedDiff, false);
  const stagedFiles = parseUnifiedDiff(snapshot.stagedDiff, true);

  const untrackedParsed = (snapshot.untrackedFiles || []).map((uf) => {
    const rawLines = uf.content.replace(/\r\n/g, "\n").split("\n");
    return {
      path: uf.path,
      staged: false,
      status: "untracked",
      group: classifyGroup(uf.path),
      headerLines: [],
      additions: rawLines.length,
      deletions: 0,
      hunks: [
        {
          index: 0,
          id: `untracked:${uf.path}#0`,
          header: `@@ -0,0 +1,${rawLines.length} @@ (new untracked file)`,
          oldStart: 0,
          oldLines: 0,
          newStart: 1,
          newLines: rawLines.length,
          lines: rawLines.map((text, idx) => ({ type: "add", oldLine: null, newLine: idx + 1, text, raw: `+${text}` })),
        },
      ],
      signals: [],
    };
  });

  const allFiles = [...unstagedFiles, ...stagedFiles, ...untrackedParsed].map((f) => ({
    ...f,
    key: `${f.staged ? "staged" : f.status === "untracked" ? "untracked" : "unstaged"}:${f.path}`,
    signals: detectSignals(f),
  }));

  const totalAdditions = allFiles.reduce((s, f) => s + f.additions, 0);
  const totalDeletions = allFiles.reduce((s, f) => s + f.deletions, 0);
  const totalSignals = allFiles.reduce((s, f) => s + f.signals.length, 0);

  return {
    repoRoot: snapshot.repoRoot,
    branch: snapshot.branch,
    summary: {
      files: allFiles.length,
      additions: totalAdditions,
      deletions: totalDeletions,
      signals: totalSignals,
    },
    files: allFiles,
  };
}
