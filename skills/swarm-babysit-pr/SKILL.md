---
name: swarm-babysit-pr
description: Multi-model Swarm PR babysitter for GitHub and GitLab: harvests bot and swarm-debate-review threads, verifies every claim against real code, fixes blockers in one consolidated push, runs cross-family verification, replies with attribution, resolves closed loops, and re-runs swarm-debate-review until merge-ready. Use for any babysit, watch-the-PR, or resolve-review-comments request.
license: MIT
metadata:
  version: 1.0.0
---

# swarm-babysit-pr

Carries a GitHub PR or GitLab MR from "just opened" to "zero unresolved threads and clean merge gate" using Antigravity's native `swarm` tool and a cross-platform Node 18+ thread harvester (`swarm-threads.mjs` — works on Windows, macOS, and Linux without `bash` or `jq`).

**Explicit tool authorization:** This skill explicitly instructs the coordinator to call `swarm` (`models`, `title`, `add`, `model`, `status`, `kill`) to run verification, repair, and re-review workers.

## The Three Golden Rules
1. **Verify before you believe.** Bot severity badges (`P0`/`P1`) are hypotheses, not facts. Read the real code path before agreeing or disagreeing.
2. **Publish before you answer.** Never reply "fixed" or resolve a thread while the fix exists only locally. Push once, verify the remote SHA, then reply and resolve. *(Rejections need no push — reply with code evidence and resolve immediately.)*
3. **Every thread gets a written answer.** Silence looks like "ignored." Human reviewer comments (without a `<!-- debate-review` marker) are NEVER fixed autonomously — surface them directly to the user.

## Credit-Smart Swarm Roster (`eco` default vs `max`)

Call `swarm(action:"models", all:true)` upfront and lock distinct model families:
- **`eco` (Default — stretches Claude credits 5×–10×):**
  - `verifier` (`workspace:"inherit"`, read-only) → **Neon** or **Carbon**: verifies every bot/`debate-review` claim against real code and drafts exact `CONFIRMED_BLOCKING` / `CONFIRMED_NON_BLOCKING` / `REJECTED` verdicts.
  - `fixer` (`workspace:"share"`) → **Claude Sonnet** (for surgical multi-file blockers) or **Neon** (for straightforward backend/test blockers); hot-swap via `swarm(action:"model")` on any `429`/quota error.
  - `gate-checker` (`workspace:"inherit"`, read-only) → **Carbon** (different family from `fixer`): runs builds, unit/integration tests, and checks that fixes do not introduce regressions.
  - `sniper-arbiter` (`workspace:"inherit"`, conditional) → **Claude Opus** ONLY if a blocker recurs twice or two reviewers directly contradict each other on a P0/P1 line.
- **`max` (High-Stakes Release PRs):** `verifier` (**Carbon**) → `fixer` (**Claude Opus** / **Sonnet**) → `gate-checker` (**Neon**) → re-review via `swarm-debate-review` (`max`).

## Procedure

### Step 1 — Harvest both surfaces (inline threads + top-level reviews)
Run the bundled zero-dependency Node harvester from the repository:

```bash
node "<skill-dir>/scripts/swarm-threads.mjs" harvest <PR_NUMBER> --out "<cache-dir>/round-<k>.json"
```

- Always inspect the printed raw totals (`raw_threads`, `raw_reviews`, `unresolved_reviewer_threads`, `human_threads`) before acting — never trust a filtered count without its unfiltered twin.
- On round 2+, run `diff-rounds --prev round-<k-1>.json --curr round-<k>.json` to isolate genuinely new or bumped threads.
- Surface any `human_threads` to the user immediately; scope autonomous work strictly to `author_bot: true` or `debate_review: true` threads.

**Completion criterion:** Round JSON saved, raw counts inspected, human vs bot/debate-review threads separated.

### Step 2 — Independent verification (`verifier`, read-only)
Spawn `verifier` (`workspace:"inherit"`, read-only) with the unresolved reviewer threads JSON:
- Check every finding (`F*`/`C*`/`D*`, Codex, Greptile, etc.) against the actual current code (especially `outdated: true` lines and `debate_status: contested` threads).
- Classify each finding by **real impact** (not badge):
  - **Blocking:** real bug/wrong behavior, security/auth/data-loss exposure, spec violation, migration hazard, failing/flaky test.
  - **Non-blocking:** naming, style, docs, micro-optimizations, optional extractions.
  - **Rejected:** factually wrong, unreachable, or already guarded (MUST cite `file:line`).
- Read [references/babysit-playbook.md](references/babysit-playbook.md) for exact reply attribution format and API commands.

**Completion criterion:** Every unresolved reviewer thread has a code-verified verdict (`CONFIRMED_BLOCKING`, `CONFIRMED_NON_BLOCKING`, or `REJECTED`).

### Step 3 — Close rejections immediately, fix all blockers in ONE pass
1. For every `REJECTED` thread, post an attributed reply citing the exact `file:line` guard via `swarm-threads.mjs reply --pr <N> --reply-to <id> --body-file <f> --resolve <thread_id>`.
2. For all `CONFIRMED_BLOCKING` findings:
   - Spawn `fixer` (`workspace:"share"`) to reproduce each blocker with a failing test where practical and fix ALL blockers in one consolidated pass.
   - Land the `fixer`'s changes into the coordinator workspace, then have `gate-checker` (distinct model family) run the repository's build & test gate once.
   - Commit and push **once per round** (never one push per finding), confirm the remote HEAD SHA, then reply to every fixed thread naming the fix commit SHA and resolve it.
3. For all `CONFIRMED_NON_BLOCKING` findings, present **one batched list** to the user with a recommendation per item (fix in next push / open issue / decline).

**Completion criterion:** All blocking fixes pushed in a single commit, gate green, every fixed & rejected thread replied to and resolved.

### Step 4 — Re-review within budget & merge gate
- **Budget:** At most **2 consolidated repair pushes** and **2 re-review cycles** per invocation unless the user explicitly asks to continue.
- After pushing, trigger the repo's primary reviewer on the exact new HEAD SHA:
  - **`swarm-debate-review`** (`eco` mode default, or `max` if requested) — runs natively on the new commit SHA and outputs `<!-- debate-review head=<sha> ... -->`.
  - **Codex / Greptile** (if installed on the repo) — wait within budget without tight polling and verify `commit_id === head`.
- **Clean Merge Gate:** Zero unresolved reviewer threads, primary reviewer's latest round matches exact final `head` SHA with `agreed=0` and `contested=0`, CI green.
- Kill all finished Swarm workers cleanly (`swarm(action:"kill", name:...)`), report rounds run, commit SHAs, rejected claims, filed issues, and ask the user whether to merge. **Never merge autonomously.**

## Stop & Escalate Immediately When
- A human reviewer left a comment.
- A confirmed finding requires a breaking change well outside the PR's scope.
- The same finding recurs after a retry (indicates a wrong mental model of the root cause).
- CI fails due to infrastructure/flaky runners rather than code.
- The 2-repair-cycle budget is reached or the user says "stop" / "push what you have".
