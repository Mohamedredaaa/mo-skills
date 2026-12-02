#!/usr/bin/env node
/**
 * swarm-review-kit.mjs — Zero-dependency helper for swarm-debate-review.
 * Commands:
 *   prepare  --local [--repo-dir <dir>] [--base <ref>] [--spec <file>] [--pr-title <t>] [--pr-body <b>]
 *   validate --input <final.json>
 *   render   --input <final.json> [--models "opus,carbon,neon,sonnet"] [--out <review.md>] [--contested keep|drop]
 */

import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";

function parseArgs(argv) {
  const cmd = argv[0];
  const flags = {};
  for (let i = 1; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const k = a.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith("--")) {
        flags[k] = true;
      } else {
        flags[k] = next;
        i++;
      }
    }
  }
  return { cmd, flags };
}

function git(cwd, args, allowFail = false) {
  try {
    return execFileSync("git", args, { cwd, encoding: "utf8", maxBuffer: 50 * 1024 * 1024 }).trimEnd();
  } catch (err) {
    if (allowFail) return "";
    throw err;
  }
}

function sanitizeSegment(s) {
  return String(s || "unknown").replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 64);
}

function walkNonGitFiles(root, maxFiles = 300) {
  const ignore = new Set(["node_modules", ".next", ".git", "dist", "build", ".cache", "vendor", "out"]);
  const out = [];
  function walk(dir) {
    if (out.length >= maxFiles) return;
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of entries) {
      if (out.length >= maxFiles) break;
      if (ignore.has(ent.name)) continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full);
      else out.push(path.relative(root, full).replace(/\\/g, "/"));
    }
  }
  walk(root);
  return out;
}

function cmdPrepare(flags) {
  const repoDir = path.resolve(flags["repo-dir"] || process.cwd());
  const gitTop = git(repoDir, ["rev-parse", "--show-toplevel"], true);
  const isGit = Boolean(gitTop);
  const topLevel = isGit ? gitTop : repoDir;
  const repoName = path.basename(topLevel);
  const branch = isGit ? git(topLevel, ["rev-parse", "--abbrev-ref", "HEAD"], true) || "detached" : "no-git";
  const head = isGit ? git(topLevel, ["rev-parse", "HEAD"], true) || "working-tree" : "snapshot";

  let base = flags.base || "";
  let diffText = "";
  let changedFiles = [];

  if (!isGit) {
    base = "full-tree";
    changedFiles = walkNonGitFiles(topLevel);
    diffText = `# Non-git directory snapshot (${changedFiles.length} source files indexed)\n` + changedFiles.map((f) => `FILE: ${f}`).join("\n");
  } else {
    if (!base) {
      const status = git(topLevel, ["status", "--porcelain"], true);
      if (status) {
        base = "HEAD";
      } else {
        for (const candidate of ["origin/main", "origin/master", "main", "master", "HEAD~1"]) {
          const ok = git(topLevel, ["rev-parse", "--verify", candidate], true);
          if (ok && ok !== head) {
            base = candidate;
            break;
          }
        }
        if (!base) base = "HEAD";
      }
    }

    if (base === "HEAD") {
      const unstaged = git(topLevel, ["diff", "HEAD"], true);
      const untracked = git(topLevel, ["ls-files", "--others", "--exclude-standard"], true)
        .split(/\r?\n/)
        .filter(Boolean);
      diffText = unstaged;
      const trackedChanged = git(topLevel, ["diff", "--name-only", "HEAD"], true)
        .split(/\r?\n/)
        .filter(Boolean);
      changedFiles = [...new Set([...trackedChanged, ...untracked])];
      if (untracked.length > 0) {
        diffText += "\n\n# Untracked new files:\n" + untracked.map((f) => `+ ${f}`).join("\n");
      }
    } else {
      diffText = git(topLevel, ["diff", `${base}...HEAD`], true);
      changedFiles = git(topLevel, ["diff", "--name-only", `${base}...HEAD`], true)
        .split(/\r?\n/)
        .filter(Boolean);
    }
  }

  const standardsCandidates = ["AGENTS.md", "CLAUDE.md", "CONTRIBUTING.md", "CODING_STANDARDS.md"];
  const standardsFound = standardsCandidates.filter((f) => fs.existsSync(path.join(topLevel, f)));

  let specText = "";
  if (flags.spec && fs.existsSync(flags.spec)) {
    specText = fs.readFileSync(flags.spec, "utf8");
  }

  const runDir = path.join(
    os.homedir(),
    ".cache",
    "swarm-debate-review",
    "local",
    sanitizeSegment(repoName),
    sanitizeSegment(branch),
    sanitizeSegment(head.slice(0, 12)),
  );
  fs.mkdirSync(runDir, { recursive: true });

  const diffPath = path.join(runDir, "diff.patch");
  const contextPath = path.join(runDir, "context.json");
  fs.writeFileSync(diffPath, diffText, "utf8");

  const context = {
    repo_dir: topLevel,
    repo_name: repoName,
    branch,
    base,
    head,
    changed_files: changedFiles,
    diff_bytes: Buffer.byteLength(diffText, "utf8"),
    diff_empty: diffText.trim().length === 0,
    standards_files: standardsFound,
    pr_title: flags["pr-title"] || "",
    pr_body: flags["pr-body"] || "",
    spec: specText,
    diff_path: diffPath,
    run_dir: runDir,
    created_at: new Date().toISOString(),
  };
  fs.writeFileSync(contextPath, JSON.stringify(context, null, 2), "utf8");
  console.log(JSON.stringify(context, null, 2));
}

function computeLevel(finding) {
  const sev = String(finding.severity || "").toLowerCase();
  const axis = String(finding.axis || "").toLowerCase();
  if (sev === "blocking" && axis === "security") return "P0";
  if (sev === "blocking") return "P1";
  return "P2";
}

function validateFinal(doc) {
  const errors = [];
  if (!doc || typeof doc !== "object") return ["Document must be a JSON object"];
  if (doc.schema !== "debate-review.final.v1") {
    errors.push(`Expected schema "debate-review.final.v1", got ${JSON.stringify(doc.schema)}`);
  }
  if (!doc.head || typeof doc.head !== "string") errors.push("Missing string field: head");
  if (!doc.summary || typeof doc.summary !== "string") errors.push("Missing string field: summary");
  if (!Array.isArray(doc.findings)) {
    errors.push("Missing array field: findings");
    return errors;
  }
  const seen = new Set();
  for (const [i, f] of doc.findings.entries()) {
    const p = `findings[${i}]`;
    if (!f.id) errors.push(`${p}: missing id`);
    else if (seen.has(f.id)) errors.push(`${p}: duplicate id ${f.id}`);
    else seen.add(f.id);

    if (!["agreed", "contested", "withdrawn"].includes(f.status)) {
      errors.push(`${p}: invalid status ${JSON.stringify(f.status)}`);
    }
    if (String(f.id || "").startsWith("D") && f.status === "contested") {
      errors.push(`${p}: gap finding D* cannot end as contested (must be agreed or withdrawn)`);
    }
    if (!["blocking", "non-blocking"].includes(f.severity)) {
      errors.push(`${p}: invalid severity ${JSON.stringify(f.severity)}`);
    }
    for (const req of ["file", "claim", "evidence", "recommendation", "debate_note"]) {
      if (!f[req] || typeof f[req] !== "string") errors.push(`${p}: missing string ${req}`);
    }
    if (typeof f.line_start !== "number" || f.line_start < 1) errors.push(`${p}: line_start must be >= 1`);
    if (typeof f.line_end !== "number" || f.line_end < f.line_start) errors.push(`${p}: line_end must be >= line_start`);
  }
  return errors;
}

function readJSON(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, ""));
}

function cmdValidate(flags) {
  if (!flags.input || !fs.existsSync(flags.input)) {
    console.error("Missing --input <final.json>");
    process.exit(1);
  }
  const doc = readJSON(flags.input);
  const errors = validateFinal(doc);
  if (errors.length > 0) {
    console.error("INVALID final.json:\n- " + errors.join("\n- "));
    process.exit(1);
  }
  const kept = doc.findings.filter((f) => f.status !== "withdrawn");
  const stats = {
    valid: true,
    total: doc.findings.length,
    agreed: doc.findings.filter((f) => f.status === "agreed").length,
    contested: doc.findings.filter((f) => f.status === "contested").length,
    withdrawn: doc.findings.filter((f) => f.status === "withdrawn").length,
    p0: kept.filter((f) => computeLevel(f) === "P0").length,
    p1: kept.filter((f) => computeLevel(f) === "P1").length,
    p2: kept.filter((f) => computeLevel(f) === "P2").length,
  };
  console.log(JSON.stringify(stats, null, 2));
}

function cmdRender(flags) {
  if (!flags.input || !fs.existsSync(flags.input)) {
    console.error("Missing --input <final.json>");
    process.exit(1);
  }
  const doc = readJSON(flags.input);
  const errors = validateFinal(doc);
  if (errors.length > 0) {
    console.error("INVALID final.json:\n- " + errors.join("\n- "));
    process.exit(1);
  }
  const dropContested = flags.contested === "drop";
  const kept = doc.findings.filter((f) => f.status === "agreed" || (!dropContested && f.status === "contested"));
  const agreed = kept.filter((f) => f.status === "agreed").length;
  const contested = kept.filter((f) => f.status === "contested").length;
  const withdrawn = doc.findings.filter((f) => f.status === "withdrawn").length;
  const p0 = kept.filter((f) => computeLevel(f) === "P0").length;
  const p1 = kept.filter((f) => computeLevel(f) === "P1").length;
  const p2 = kept.filter((f) => computeLevel(f) === "P2").length;

  const models = flags.models || "swarm-council";
  const sha7 = String(doc.head || "").slice(0, 7);

  const lines = [];
  lines.push(
    `<!-- debate-review head=${doc.head} engine=swarm models=${models} agreed=${agreed} contested=${contested} p0=${p0} p1=${p1} p2=${p2} -->`,
  );
  lines.push("| Level | Count |");
  lines.push("| --- | ---: |");
  lines.push(`| P0 | ${p0} |`);
  lines.push(`| P1 | ${p1} |`);
  lines.push(`| P2 | ${p2} |`);
  lines.push(`| contested | ${contested} |`);
  lines.push(`| withdrawn (dropped) | ${withdrawn} |`);
  lines.push("");
  lines.push(`**swarm-debate-review** on \`${sha7}\` — council: \`${models}\`.`);
  lines.push("");
  lines.push(doc.summary);
  lines.push("");

  for (const f of kept) {
    const level = computeLevel(f);
    const alert = level === "P0" ? "CAUTION" : level === "P1" ? "WARNING" : "NOTE";
    const headline =
      f.status === "contested"
        ? `**${level}, contested. The challenge disagreed; the judge holds it, reasons below.** ${f.claim}`
        : `**${level}, agreed after multi-model debate.** ${f.claim}`;

    lines.push(`---`);
    lines.push(`### \`${f.file}:${f.line_start}-${f.line_end}\``);
    lines.push(`<!-- debate-review:${f.id} status=${f.status} severity=${f.severity} level=${level} -->`);
    lines.push(`> [!${alert}]`);
    lines.push(`> ${headline}`);
    lines.push("");
    lines.push(f.evidence);
    lines.push("");
    lines.push(`Suggested: ${f.recommendation}`);
    lines.push("");
    lines.push(`_${f.debate_note}_`);
    lines.push("");
  }

  const md = lines.join("\n");
  if (flags.out) {
    fs.writeFileSync(flags.out, md, "utf8");
  }
  console.log(md);
}

const { cmd, flags } = parseArgs(process.argv.slice(2));
if (cmd === "prepare") cmdPrepare(flags);
else if (cmd === "validate") cmdValidate(flags);
else if (cmd === "render") cmdRender(flags);
else {
  console.error("Usage: swarm-review-kit.mjs <prepare|validate|render> [options]");
  process.exit(2);
}
