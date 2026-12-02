# swarm-babysit-pr — Playbook, Attribution & Forge Commands

## Attribution Format (Mandatory on Every Reply)
Fetch the authenticated account owner name once per session:
- GitHub: `gh api user --jq '.name // .login'`
- GitLab: `glab api user | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log(d.name||d.username)"`

Open every PR reply with:
```markdown
I am <model-slug> writing on behalf of <user>.
```

### Confirmed & Fixed Template (Only AFTER push!)
```markdown
I am <model-slug> writing on behalf of <user>.

Confirmed and fixed in `<short-sha>`. <One sentence naming the bug confirmed in code>. Added regression test `<test-name>` and verified the build/test gate passes.
```

### Rejected with Proof Template (Can post & resolve immediately)
```markdown
I am <model-slug> writing on behalf of <user>.

Declining this finding. <One sentence proving why it is unreachable or already guarded, citing `path/to/file.go:123`>. Leaving behavior as-is.
```

### Deferred Template (Only AFTER creating the issue)
```markdown
I am <model-slug> writing on behalf of <user>.

Deferred to #<issue-number> as non-blocking follow-up outside this PR's scope.
```

## CLI Helper Commands (`swarm-threads.mjs`)

1. **Harvest PR threads & reviews:**
```bash
node "<skill-dir>/scripts/swarm-threads.mjs" harvest <PR_NUMBER> [--repo-dir <dir>] [--out <round.json>]
```

2. **Compare two rounds:**
```bash
node "<skill-dir>/scripts/swarm-threads.mjs" diff-rounds --prev <r1.json> --curr <r2.json>
```

3. **Reply inside an inline thread (and optionally resolve):**
```bash
node "<skill-dir>/scripts/swarm-threads.mjs" reply --pr <PR_NUMBER> --reply-to <comment_or_discussion_id> --body-file <reply.md> [--resolve <thread_id>]
```

4. **Post a top-level round summary comment (for top-level reviews without inline threads):**
```bash
node "<skill-dir>/scripts/swarm-threads.mjs" comment --pr <PR_NUMBER> --body-file <summary.md>
```

## Merge-Gate Checklist
Before asking the user to merge, confirm ALL four:
1. Re-harvest immediately before reporting (catches late bot rounds).
2. Latest review SHA matches exact remote `HEAD` SHA (`commit_id === head` or `debate_head === head`).
3. `unresolved_reviewer_threads === 0` and `debate_agreed === 0` and `debate_contested === 0`.
4. CI checks green and all Swarm workers killed cleanly.
