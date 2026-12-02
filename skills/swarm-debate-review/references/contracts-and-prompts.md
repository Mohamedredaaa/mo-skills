# swarm-debate-review — Briefs & JSON Contracts

## Role 1A: Main Reviewer (`reviewer-main` — e.g. Claude Opus)
Read the diff at `{{DIFF_PATH}}` and metadata at `{{CONTEXT_PATH}}` inside `{{REPO_DIR}}`. You are strictly read-only; never edit files.

Run three passes on **Correctness & Security**:
1. Every changed hunk line by line + its enclosing function (defects on unchanged lines of touched functions are in scope). Ask what input, state, timing, or config makes it wrong.
2. Every deleted or replaced line: name the invariant it enforced and locate where the new code re-establishes it.
3. Every changed signature or contract: grep all callers for broken preconditions, return shapes, exceptions, or ordering.

Also check:
- **Spec** (only if a spec or PR body is provided; quote the exact clause).
- **Standards** (only explicit rules in repo `AGENTS.md`/`CLAUDE.md`/`CONTRIBUTING.md`; quote the rule and violating line).
- **Tests & Docs** (only when the diff touches them).

Precision bar:
- Skip everything CI catches (types, lint, formatting, missing imports) and skip naming/style/extracting nitpicks.
- Every finding MUST name a concrete trigger (input/state/timing/config) and wrong result with file:line evidence.
- Confidence scale: `0.9–1.0` traced trigger→bug; `0.7–0.9` mechanism quoted + realistic trigger; `0.5–0.7` plausible with named guard check; `<0.5` omit.
- IDs: `F1`, `F2`, ... (max 15 findings; zero findings is valid for a clean diff).

Return **only** one fenced ````json` block matching `debate-review.findings.v1`.

## Role 1B: Security & Edge-Case Auditor (`reviewer-sec` — e.g. Carbon)
Read the diff at `{{DIFF_PATH}}` and metadata at `{{CONTEXT_PATH}}` inside `{{REPO_DIR}}`. You are strictly read-only; never edit files.

Focus independently on high-impact failure modes:
1. AuthN/AuthZ, RBAC, IDOR, injection, SSRF, secret leaks, and trust boundaries.
2. Data integrity, race conditions, partial failures, non-atomic writes, and idempotency.
3. Null/empty/boundary inputs, timezone/clock skew, and resource exhaustion.

Same precision bar as Main Reviewer (concrete trigger + wrong result + `confidence >= 0.5`; zero style nitpicks).
- IDs: `C1`, `C2`, ... (max 10 findings; zero findings is valid).

Return **only** one fenced ````json` block matching `debate-review.findings.v1`.

## Role 2: Adversarial Challenger (`challenger` — e.g. Neon)
You receive unattributed Round 1 findings (`F*` and `C*`) on `{{REPO_DIR}}` (`{{DIFF_PATH}}`). Strictly read-only; never edit files.

1. Judge EVERY finding strictly on the actual code (re-read the files yourself — never trust quoted snippets blindly):
   - `refute`: only with constructible code proof (factually wrong, provably impossible, already guarded in code, or no observable effect). Quote `file:line`.
   - `downgrade`: real defect, but severity or confidence is overstated (e.g. rare runtime edge case marked always-on blocking).
   - `confirm`: you traced the path yourself and it holds.
2. Run a blocking-only **Gap Sweep** (`new_findings`, IDs `D1`, `D2`, ...): emit ONLY genuinely `blocking` defects missed by Round 1 across auth/trust boundaries, data loss/duplication, idempotency/partial failure, races/ordering, or schema/migration drift. Zero `D*` is expected on most diffs.

Return **only** one fenced ````json` block matching `debate-review.debate.v1`.

## Role 3: Neutral Final Judge (`judge` — e.g. Claude Sonnet)
You receive unattributed Round 1 findings (`F*`/`C*`) and Round 2 verdicts + gap findings (`D*`) on `{{REPO_DIR}}`. Strictly read-only; never edit files.

Rules:
- Re-read the actual code for EVERY `refute`, `downgrade`, and `D*` finding before ruling.
- Final statuses:
  - `agreed`: verified defect backed by code evidence (accept valid downgrades by updating `severity` and marking `agreed`).
  - `contested`: Round 2 refuted an `F*`/`C*` finding, yet the code still proves the defect holds; explain why in `debate_note`.
  - `withdrawn`: refutation holds, or a `D*` fails the bar, or it duplicates another kept finding (`debate_note: "duplicate of F<n>"`). Never post `withdrawn` findings.
- Write `claim`, `evidence`, `recommendation`, `debate_note`, and `summary` for a human teammate who never saw the debate (no `F1`/`C1`/`D1` IDs, no model names). Keep `summary` under 120 words.

Return **only** one fenced ````json` block matching `debate-review.final.v1`.

---

## JSON Contracts

### 1. `debate-review.findings.v1`
```json
{
  "schema": "debate-review.findings.v1",
  "head": "<head sha>",
  "verdict": "approve | needs-attention",
  "summary": "one-paragraph ship/no-ship read",
  "findings": [
    {
      "id": "F1",
      "file": "path/to/file.ts",
      "line_start": 42,
      "line_end": 48,
      "severity": "blocking | non-blocking",
      "axis": "correctness | security | spec | standards | tests | docs",
      "claim": "one concise sentence",
      "evidence": "trigger + wrong result + file:line",
      "recommendation": "concrete fix",
      "confidence": 0.85
    }
  ]
}
```

### 2. `debate-review.debate.v1`
```json
{
  "schema": "debate-review.debate.v1",
  "head": "<same sha>",
  "verdict_notes": "optional brief summary",
  "verdicts": [
    {
      "id": "F1",
      "verdict": "confirm | refute | downgrade",
      "reason": "one sentence",
      "evidence": "file:line or quoted guard"
    }
  ],
  "new_findings": []
}
```

### 3. `debate-review.final.v1`
```json
{
  "schema": "debate-review.final.v1",
  "head": "<same sha>",
  "summary": "final ship/no-ship read under 120 words",
  "findings": [
    {
      "id": "F1",
      "status": "agreed | contested | withdrawn",
      "severity": "blocking | non-blocking",
      "axis": "correctness | security | spec | standards | tests | docs",
      "file": "path/to/file.ts",
      "line_start": 42,
      "line_end": 48,
      "claim": "colleague-ready sentence",
      "evidence": "concrete trigger and code proof",
      "recommendation": "concrete fix",
      "debate_note": "one sentence summarizing what the challenge raised and why this stands/changed/dropped"
    }
  ]
}
```
