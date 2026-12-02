---
name: swarm-debate-review
description: Multi-model adversarial code review using Antigravity's native /swarm (e.g. Claude Opus, Neon, Carbon, Claude Sonnet) instead of delegate-skills. Use when reviewing a local working tree, branch diff, or PR/MR with multiple models debating findings before outputting a verified, zero-noise, babysit-pr-compatible review.
license: MIT
metadata:
  version: 1.0.0
---

# swarm-debate-review

Multi-model adversarial review run natively on Antigravity's `swarm` tool. Distinct model families review independently, attack each other's findings against the real codebase, and hand a neutral judge the final call. Zero `delegate-skills` dependency. Output stays 100% compatible with `babysit-pr` HTML markers (`<!-- debate-review ... -->`).

**Explicit tool authorization:** This skill explicitly instructs the coordinator to call `swarm` (`models`, `title`, `add`, `model`, `status`, `kill`) to run the read-only review council.

## Modes & Credit-Smart Rosters

Pick the mode based on stakes (default to **`eco`** unless the user asks for `max` / release-audit):

- **`eco` — Credit-Saver / Longevity Mode (Default — saves ~80–90% Claude Opus/Sonnet credits):**
  - **Round 1 (Heavy Diff Reading — 0 Claude tokens):** `reviewer-main` on **Neon** (3-pass diff + caller grep → `F*`) + `reviewer-sec` on **Carbon** (parallel security/edge-case scan → `C*`).
  - **Round 2 (Targeted Cross-Family Challenge):**
    - If Round 1 produced ≥ 1 finding OR the diff touches sensitive paths (`auth`, `payment`, `billing`, `rbac`, `crypto`, `checkout`, `migration`), spawn `challenger` on **Claude Sonnet** with **only the compact findings JSON and exact cited `file:line` slices** (never dump the entire repo).
    - If Round 1 found 0 issues on a routine diff, have **Carbon** run the blocking-only gap sweep against **Neon** (**zero Claude credits spent**).
  - **Round 3 (Sniper Judge — Opus ONLY on P0/P1 disputes):**
    - If Round 2 cleanly confirmed/downgraded/withdrew everything without blocking disputes, `challenger` emits `debate-review.final.v1` directly (skip Round 3!).
    - Spawn `judge` on **Claude Opus** ONLY when a blocking (`P0`/`P1`) finding is actively refuted and needs a final tie-breaker on the disputed lines (<2k tokens).
- **`max` — High-Stakes 4-Model Full Council (Releases, Auth/Payments, Major Architecture):**
  1. `reviewer-main` — **Claude Opus** (primary 3-pass review → `F*`)
  2. `reviewer-sec` — **Carbon** (parallel security & edge-case sweep → `C*`)
  3. `challenger` — **Neon** (adversarial cross-examination + blocking-only gap sweep → `D*`)
  4. `judge` — **Claude Sonnet** (neutral final arbiter → `debate-review.final.v1`)
- **`fast` — 2-Model Quick Debate:** **Neon** (`reviewer-main`) vs **Carbon** (`challenger`) — zero Claude credits; escalate to **Claude Sonnet** only on blocking conflicts.

## Procedure

### Step 1 — Discover live models & lock the roster
1. Call `swarm(action:"models", all:true)`.
2. Match the requested model families (`opus`, `neon`, `carbon`, `sonnet`, or any custom list the user asked for) to exact model IDs returned by `swarm(action:"models")`.
3. Enforce diversity: `reviewer-main` and `challenger` MUST run on different model families. If a requested model is unavailable, substitute the closest distinct live model family and report the final roster in one line.
4. Set the board title: `swarm(action:"title", title:"Swarm Debate Review — <repo-or-pr>")`.

**Completion criterion:** Every role in the chosen council is mapped to a verified live model ID from `swarm(action:"models")`.

### Step 2 — Prepare diff, scope & standards
Run the bundled helper script to snapshot the exact diff, changed files, and repo standards (`AGENTS.md`, `CLAUDE.md`, `CONTRIBUTING.md`):

```bash
node "<skill-dir>/scripts/swarm-review-kit.mjs" prepare --local --repo-dir "<repo-path>" [--base <ref>] [--spec <spec-path>]
```

- For a GitHub/GitLab/Azure DevOps PR URL or number, fetch PR metadata and diff with `gh pr diff` / `glab mr diff` / `az repos pr` (or checkout the PR branch read-only), and pass `--pr-title`, `--pr-body`, and `--base`.
- If the diff is empty, stop immediately and tell the user there are no changes to review.
- Read [references/contracts-and-prompts.md](references/contracts-and-prompts.md) before writing worker briefs.

**Completion criterion:** `context.json` and `diff.patch` exist in the run directory and the diff is non-empty.

### Step 3 — Round 1: Parallel independent review (read-only)
Spawn `reviewer-main` and `reviewer-sec` **in parallel** using `swarm(action:"add", workspace:"inherit", ...)`:
- Both workers MUST stay strictly **read-only** (never edit files, never run destructive commands).
- Give each worker: the repo path, `diff.patch` path, `context.json` path (base, head, spec, standards), and its exact role prompt + `debate-review.findings.v1` JSON contract from [references/contracts-and-prompts.md](references/contracts-and-prompts.md).
- Wait for both workers to post their fenced ````json` blocks on the board.
- Drop any finding with `confidence < 0.5`. If both workers return zero qualifying findings, still run `challenger`'s blocking-only Gap Sweep in Round 2 before declaring the diff clean.

**Completion criterion:** All Round 1 workers have returned valid JSON matching `debate-review.findings.v1` (or been switched via `swarm(action:"model", ...)` if quota-limited).

### Step 4 — Round 2: Adversarial challenge & gap sweep
Spawn `challenger` (`Neon` or distinct family) with `swarm(action:"add", workspace:"inherit", ...)`:
- Feed it all Round 1 findings (`F*` and `C*`) **anonymized** (strip model names so it judges strictly on code).
- Require one verdict (`confirm` | `refute` | `downgrade`) with `file:line` code evidence per finding, plus blocking-only `new_findings` (`D1..Dn`) across auth/trust boundaries, data loss, idempotency, races/ordering, and schema drift.
- Wait for `challenger` to post valid `debate-review.debate.v1` JSON.

**Completion criterion:** Every Round 1 finding has an evidenced verdict and any `D*` gap finding carries a named trigger and wrong result.

### Step 5 — Round 3: Neutral final verdict
Spawn `judge` (`Claude Sonnet`, or re-mention `reviewer-main` in 2-model mode) with `swarm(action:"add", workspace:"inherit", ...)`:
- Feed it both unattributed positions (`findings` + `debate`) and the repo path.
- Require it to re-read the actual repository lines for every `refute`, `downgrade`, and `D*` finding before deciding `agreed` | `contested` | `withdrawn`, deduplicating overlaps (`duplicate of F<n>`), and writing colleague-ready prose free of internal IDs (`F1`/`C1`/`D1`).
- Wait for valid `debate-review.final.v1` JSON.

**Completion criterion:** Every finding from Rounds 1 & 2 is accounted for in `final.json` with `agreed`, `contested`, or `withdrawn`.

### Step 6 — Validate, render, optionally post, and clean up
1. Save `final.json` to the run directory and run validation + Markdown rendering:
   ```bash
   node "<skill-dir>/scripts/swarm-review-kit.mjs" validate --input "<run-dir>/final.json"
   node "<skill-dir>/scripts/swarm-review-kit.mjs" render --input "<run-dir>/final.json" --models "<roster>" --out "<run-dir>/review.md"
   ```
2. Tear down all read-only review workers cleanly with `swarm(action:"kill", name:...)` (for each worker spawned).
3. Present the rendered review summary table (`P0` / `P1` / `P2` / `contested` / `withdrawn`), every kept finding with clickable `file:///` links, and the path to `<run-dir>/review.md`.
4. Only post to GitHub/GitLab/Azure DevOps (non-approval `COMMENT` review) when the user explicitly asked to post to a PR/MR.

## Guardrails
- **Quota or model failure:** Switch the affected worker with `swarm(action:"model", name:<worker>, model:<fallback>)` so its conversation stays intact; never kill and re-add mid-round.
- **No silent edits:** Reviewers never touch repository files. Fixes belong in a separate user-approved step (or `babysit-pr`).
- **Precision bar:** Zero findings with a clean summary is the right output for a clean diff; never pad with style or CI-catchable nitpicks.
