---
name: swarm-model-router
description: Orchestrates Antigravity's native /swarm by routing every phase of a software task (architecture, exploration, coding, debugging, security audit, testing) to the model family with the highest capability-per-credit ratio across Claude Opus, Claude Sonnet, Neon, Carbon, and fast models. Use when the user wants maximum quality per model or wants to stretch Claude Opus/Sonnet credits across long multi-agent sessions.
license: MIT
metadata:
  version: 1.0.0
---

# swarm-model-router

Multi-model task router for Antigravity's native `swarm` tool. Instead of burning expensive models on bulk file reading or using weak passes on hard architecture, every phase follows the **Funnel Rule**: *wide & cheap for discovery, specialist & surgical for decisions and code, cross-family for verification*.

**Explicit tool authorization:** This skill explicitly instructs the coordinator to call `swarm` (`models`, `title`, `add`, `model`, `status`, `kill`) to execute the routed squad.

## Two Profiles (Pick One Upfront)

1. **`longevity` (Max Credit Life — Default for daily work & long sessions):**
   - **Wide exploration, codebase mapping, log triage, repetitive edits, boilerplate tests:** **Neon** / **Carbon** (or fast models like Flash if listed).
   - **Precision feature code, UI polish, TypeScript/Go refactors, targeted PR fixes:** **Claude Sonnet** (fed ONLY the distilled file list + interface contract from the explorer).
   - **Hard architecture, security threat model, nasty concurrency/root-cause bugs, final tie-breaking:** **Claude Opus** (called strictly as a short, surgical 1–2 turn sniper — never to scan 50 files!).
2. **`peak` (Max Output Quality — Critical features, launches, security rewrites):**
   - **Phase 1 — Architect (`architect`, `workspace:"inherit"`):** **Claude Opus** reads only the core files/summary and writes a tight spec + module seams + invariants.
   - **Phase 2 — Parallel Builders (`builder-*`, `workspace:"share"`):** **Claude Sonnet** (frontend/UI/complex contracts) + **Neon** (backend/services/migrations/tests) build disjoint file slices in parallel with zero merge overlap.
   - **Phase 3 — Independent Verifier (`verifier`, `workspace:"inherit"`):** **Carbon** runs tests, builds, and adversarial security/edge-case checks against the Architect's invariants (cross-family verification so builders never grade their own homework).
   - **Phase 4 — Sniper Escalation (Conditional):** Re-engage **Claude Opus** ONLY if `verifier` uncovers an architectural or security blocker.

## Procedure

### Step 1 — Discover live models & announce the plan
1. Call `swarm(action:"models", all:true)`.
2. Map each role in the selected profile (`longevity` or `peak`) to an exact live model ID returned by `swarm(action:"models")`.
3. Never assign the same model family to both builder and verifier.
4. Set a clear board title: `swarm(action:"title", title:"<Profile> Squad — <task>")`.

**Completion criterion:** Every squad role has a verified live model ID and disjoint file ownership.

### Step 2 — Run the Funnel (Context Distillation Before Expensive Models)
Before spawning **Claude Opus** or **Claude Sonnet** on a large repository:
1. Spawn a read-only explorer (`explorer`, `workspace:"inherit"`) on **Neon** or a fast model to map relevant files, exact line ranges, symbols, and existing tests into a compact brief (<1,500 words).
2. Read [references/model-playbooks.md](references/model-playbooks.md) for the exact per-model strengths, anti-patterns, and brief templates.

**Completion criterion:** Expensive models receive a pre-distilled shortlist of exact files and contracts instead of exploring blindly.

### Step 3 — Execute specialist phases & merge cleanly
1. For parallel editing workers, ALWAYS pass `workspace:"share"` and assign strictly non-overlapping file paths in each brief.
2. Land/merge each `share` worker's verified changes into the coordinator workspace before calling `swarm(action:"kill", name:...)`.
3. Run the independent cross-family `verifier` (`Carbon` or `Neon`, `workspace:"inherit"`) to run builds, unit/integration tests, and edge-case checks.

**Completion criterion:** All builds and tests pass after merging, verified by a model family that did not write the code.

### Step 4 — Quota resilience & teardown
- If any worker hits quota or rate limits, switch it cleanly with `swarm(action:"model", name:<worker>, model:<next-family>)` and state why — never `kill` and `add` a fresh worker mid-task.
- Once changes are merged and verified, kill all completed workers with `swarm(action:"kill", name:...)` and report a concise summary of which model handled which part.
