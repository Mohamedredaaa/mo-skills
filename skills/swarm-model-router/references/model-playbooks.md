# Model Strength Matrix & Anti-Patterns

Use this reference when assigning roles in `swarm-model-router`. Always match against live IDs returned by `swarm(action:"models", all:true)`.

## Strength Matrix

| Model Family | Peak Strength (Assign Here) | Credit Waste (Keep Off) | Ideal Workspace |
|---|---|---|---|
| **Claude Opus** | Hard architecture, subtle root-cause debugging, security/auth threat models, state-machine invariants, tie-breaking P0/P1 review disputes. | Bulk repo exploration, reading 20+ files raw, repetitive CRUD/CSS/copy edits, log grepping. | `inherit` (short sniper turns) |
| **Claude Sonnet** | Clean multi-file implementation, React/Next.js/UI craftsmanship, strict TypeScript/Go refactors, targeted PR reviews with exact line slices. | Unbounded search across unknown repos, mechanical bulk renames. | `share` (builder) or `inherit` (reviewer) |
| **Neon** | Fast wide codebase mapping, backend/API/script implementation, high-throughput parallel tasks, adversarial first-pass code review & gap sweeps. | Final tie-breaker on subtle security/design ambiguity without cross-check. | `inherit` (explorer/challenger) or `share` (builder) |
| **Carbon** | Independent security & invariant auditing, edge-case hunting, test suite execution & verification, cross-checking Neon or Claude outputs. | Pure visual UI layout tweaks or marketing copy. | `inherit` (auditor/verifier) |
| **Fast / Flash Models** | Indexing 50+ files, summarizing logs/diffs, mechanical format migrations, pre-filtering search hits before Sonnet/Opus. | Complex stateful refactors or security sign-off. | `inherit` (pre-processor) |

## Credit-Protection Rules (Longevity Profile)

1. **Pre-distill before Claude:** An explorer (`Neon`/fast) turns a 40-file codebase into a 40-line map (`file:line` + interfaces). Only that map enters `Sonnet` or `Opus`.
2. **Short briefs, strict scope:** Cap each `Opus` assignment to one concrete question or design contract (e.g. "Verify these 3 auth invariants and resolve this single race condition").
3. **Zero redundant passes:** If `Neon` + `Carbon` agree cleanly on a routine change with passing tests, do not invoke `Opus` at all.
4. **Hot-swap on quota:** If `Opus` hits quota → `swarm(action:"model", ..., model:<sonnet>)`. If `Sonnet` hits quota → `swarm(action:"model", ..., model:<neon-or-carbon>)`. Keep the conversation history intact.

## Task-to-Squad Quick Recipes

- **New Feature (Longevity):** `Neon` (explore + backend) → `Sonnet` (UI + integration, `share`) → `Carbon` (tests + security verify). *(Opus = 0 tokens unless blocked.)*
- **New Feature (Peak):** `Opus` (1-turn spec & contracts) → `Sonnet` (frontend, `share`) + `Neon` (backend, `share`) → `Carbon` (verify & audit).
- **Nasty Bug Hunt:** `Neon` (reproduce + collect logs/traces) → `Opus` (root-cause diagnosis from distilled evidence) → `Sonnet` (surgical fix + regression test) → `Carbon` (verify).
- **Security Audit / Pre-Launch:** `Carbon` (OWASP/auth/data scan) + `Neon` (API/business-logic abuse scan) → `Opus` (validate P0/P1 findings & design hardened fix).
