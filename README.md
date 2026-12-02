# mo-skills

Multi-model **Agent Swarm** skills built natively for **Antigravity `/swarm`** — zero `delegate-skills` dependency, cross-platform Node 18+ helpers (Windows, macOS, Linux), and credit-smart multi-model orchestration across **Claude Opus, Claude Sonnet, Gemini Neon, Gemini Carbon, Gemini Hydrogen, and Fast models**.

## Quick Install

Install all 3 skills in one command:

```bash
npx skills add Mohamedredaaa/mo-skills
```

Or copy the folders inside `skills/` directly into your global Antigravity skills directory (`~/.gemini/config/skills/` or `~/.agents/skills/`).

---

## Included Skills

| Skill | Purpose | Key Superpowers |
| --- | --- | --- |
| **`swarm-debate-review`** | Multi-model adversarial code review (Local diff or GitHub/GitLab/Azure DevOps PR) | Parallel cross-family Round 1 (`Neon` + `Carbon`), adversarial Round 2 (`Claude Sonnet` or distinct family), conditional sniper Judge (`Claude Opus`), automatic `429` hot-swap via `swarm(action:"model")`, strict JSON contract validation, and `babysit-pr`-compatible `<!-- debate-review -->` markers. |
| **`swarm-babysit-pr`** | Autonomous PR babysitter from review rounds to merge-ready | Cross-platform zero-dependency Node 18+ thread harvester (`swarm-threads.mjs`, no bash/jq required), verifies every bot/`debate-review` claim against real code, fixes blockers in **one consolidated push**, runs cross-family build/test verification, posts attributed replies, resolves closed threads, and re-runs `swarm-debate-review` until clean. |
| **`swarm-model-router`** | General-purpose multi-model task router for any engineering task | Implements the **Funnel Rule** (*wide & cheap discovery → specialist surgical execution → independent cross-family verification*) with `longevity` (maximum credit life) and `peak` (maximum output quality) profiles across `Opus`, `Sonnet`, `Neon`, `Carbon`, and fast models. |

---

## Credit-Smart Modes (`eco` vs `max`)

Running expensive reasoning models like **Claude Opus** on raw 40-file diffs burns credits fast. Every skill in `mo-skills` defaults to **`eco` / `longevity`**:

- **`eco` / `longevity` (Default — ~80–90% Claude credit savings):**
  - High-throughput families (**Neon** + **Carbon**) handle wide exploration, diff reading, security scanning, and first-pass verification.
  - **Claude Sonnet** enters surgically on distilled `file:line` slices for precision edits or targeted cross-examination.
  - **Claude Opus** enters strictly as a short **1-turn Sniper Judge / Architect** only on disputed `P0`/`P1` blockers or hard architectural trade-offs.
  - If any model hits `429` / quota limits mid-run, workers automatically **hot-swap** via `swarm(action:"model")` without losing conversation state.
- **`max` / `peak` (High-Stakes Releases & Security Audits):**
  - Full 4-model specialist council (**Claude Opus** + **Carbon** + **Neon** + **Claude Sonnet**) with independent cross-family verification at every stage.

---

## Usage Examples

```text
# 1. Credit-saving multi-model adversarial review on current changes
Use swarm-debate-review in eco mode to review my changes

# 2. Full 4-model release audit
Use swarm-debate-review in max mode on PR #42

# 3. Babysit an open PR through review rounds until merge-ready
Use swarm-babysit-pr on PR #42

# 4. Route a complex feature across models for best capability-per-credit
Use swarm-model-router in longevity mode to implement <feature>
```

---

## نبذة سريعة بالعربي

مجموعة سكيلز مفتوحة المصدر مبنية خصيصاً لنظام **`/swarm`** المدمج في Antigravity بدون أي حاجة لـ `delegate-skills`، وتعمل على Windows وmacOS وLinux بـ Node 18+:

- **`swarm-debate-review`:** مراجعة كود بمناظرة عدائية بين عائلات موديلات مختلفة (**Neon** + **Carbon** + **Claude Sonnet/Opus** + تبديل تلقائي عند `429`) مع وضع `eco` الموفّر للكريدت ووضع `max` للإطلاقات الحساسة.
- **`swarm-babysit-pr`:** متابعة الـ PR على GitHub/GitLab تلقائياً (جمع كل الـ threads والـ reviews، التحقق من الكود، إصلاح الـ blockers في push واحد، الرد بالإثبات وإغلاق الـ threads، وإعادة الفحص حتى الجاهزية للميرج).
- **`swarm-model-router`:** توزيع أي مهمة برمجية على أقوى موديل مناسب لكل مرحلة (`longevity` لأطول عمر للكريدت أو `peak` لأقصى جودة).

## License

MIT — inspired by the adversarial review and PR-babysitting workflows of `amElnagdy/review-skills`, rebuilt natively for multi-model Agent Swarms.
