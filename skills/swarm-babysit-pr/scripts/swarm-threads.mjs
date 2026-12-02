#!/usr/bin/env node
/**
 * swarm-threads.mjs — Cross-platform (Windows/macOS/Linux) zero-dependency
 * GitHub/GitLab PR thread harvester & responder for swarm-babysit-pr.
 *
 * Commands:
 *   harvest     <pr-number> [--repo-dir <dir>] [--out <file.json>]
 *   diff-rounds --prev <r1.json> --curr <r2.json>
 *   reply       --pr <N> --reply-to <id> --body-file <file> [--resolve <thread_id>] [--repo-dir <dir>]
 *   comment     --pr <N> --body-file <file> [--repo-dir <dir>]
 */

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

function parseArgs(argv) {
  const cmd = argv[0];
  const positional = [];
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
    } else {
      positional.push(a);
    }
  }
  return { cmd, positional, flags };
}

function run(bin, args, cwd, input = undefined) {
  return execFileSync(bin, args, {
    cwd,
    input,
    encoding: "utf8",
    maxBuffer: 50 * 1024 * 1024,
  }).trimEnd();
}

function readJSON(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, ""));
}

function detectForge(repoDir) {
  const remote = run("git", ["remote", "get-url", "origin"], repoDir);
  // Match GitHub HTTPS or SSH
  const ghMatch = remote.match(/github\.com[:/]([^/]+)\/([^/.]+?)(?:\.git)?$/i);
  if (ghMatch) {
    return { forge: "github", owner: ghMatch[1], repo: ghMatch[2], host: "github.com" };
  }
  // Match GitLab HTTPS or SSH
  const glHttps = remote.match(/^https?:\/\/([^/]+)\/(.+?)(?:\.git)?$/i);
  if (glHttps) {
    return { forge: "gitlab", host: glHttps[1], project: glHttps[2] };
  }
  const glSsh = remote.match(/^git@([^:]+):(.+?)(?:\.git)?$/i);
  if (glSsh) {
    return { forge: "gitlab", host: glSsh[1], project: glSsh[2] };
  }
  throw new Error(`Unsupported git origin remote: ${remote}`);
}

function parseDebateInlineMarker(body) {
  const m = String(body || "").match(
    /<!--\s*debate-review:([A-Za-z0-9_-]+)\s+status=(\S+)\s+severity=(\S+)(?:\s+level=(\S+))?\s*-->/,
  );
  if (!m) return null;
  return { debate_id: m[1], debate_status: m[2], debate_severity: m[3], debate_level: m[4] || null };
}

function parseDebateSummaryMarker(body) {
  const m = String(body || "").match(/<!--\s*debate-review\s+([^>]+)-->/);
  if (!m) return null;
  const kv = {};
  for (const part of m[1].trim().split(/\s+/)) {
    const eq = part.indexOf("=");
    if (eq > 0) kv[part.slice(0, eq)] = part.slice(eq + 1);
  }
  return {
    debate_head: kv.head || null,
    debate_agreed: kv.agreed !== undefined ? Number(kv.agreed) : null,
    debate_contested: kv.contested !== undefined ? Number(kv.contested) : null,
    debate_p0: kv.p0 !== undefined ? Number(kv.p0) : null,
    debate_p1: kv.p1 !== undefined ? Number(kv.p1) : null,
    debate_p2: kv.p2 !== undefined ? Number(kv.p2) : null,
  };
}

function harvestGitHub(info, prNumber, cwd) {
  const query = `
    query($owner: String!, $repo: String!, $number: Int!, $tCursor: String, $rCursor: String) {
      repository(owner: $owner, name: $repo) {
        pullRequest(number: $number) {
          number
          title
          url
          headRefOid
          author { login }
          reviewThreads(first: 100, after: $tCursor) {
            pageInfo { hasNextPage endCursor }
            nodes {
              id
              isResolved
              isOutdated
              path
              line
              originalLine
              comments(first: 50) {
                totalCount
                nodes {
                  databaseId
                  body
                  createdAt
                  url
                  author { __typename login }
                }
              }
            }
          }
          reviews(first: 100, after: $rCursor) {
            pageInfo { hasNextPage endCursor }
            nodes {
              databaseId
              state
              body
              submittedAt
              commit { oid }
              author { __typename login }
            }
          }
        }
      }
    }`;

  let tCursor = null;
  let rCursor = null;
  let prMeta = null;
  const rawThreads = [];
  const rawReviews = [];
  const seenThreadIds = new Set();
  const seenReviewIds = new Set();

  for (let page = 0; page < 20; page++) {
    const args = [
      "api",
      "graphql",
      "-f",
      `query=${query}`,
      "-F",
      `owner=${info.owner}`,
      "-F",
      `repo=${info.repo}`,
      "-F",
      `number=${prNumber}`,
    ];
    if (tCursor) args.push("-F", `tCursor=${tCursor}`);
    if (rCursor) args.push("-F", `rCursor=${rCursor}`);
    const out = JSON.parse(run("gh", args, cwd));
    const pr = out?.data?.repository?.pullRequest;
    if (!pr) throw new Error(`PR #${prNumber} not found on ${info.owner}/${info.repo}`);
    prMeta = {
      number: pr.number,
      title: pr.title,
      url: pr.url,
      head: pr.headRefOid,
      pr_author: pr.author?.login || "",
    };

    for (const node of pr.reviewThreads?.nodes || []) {
      if (!seenThreadIds.has(node.id)) {
        seenThreadIds.add(node.id);
        rawThreads.push(node);
      }
    }
    for (const rev of pr.reviews?.nodes || []) {
      if (!seenReviewIds.has(rev.databaseId)) {
        seenReviewIds.add(rev.databaseId);
        rawReviews.push(rev);
      }
    }

    const moreT = pr.reviewThreads?.pageInfo?.hasNextPage;
    const moreR = pr.reviews?.pageInfo?.hasNextPage;
    tCursor = moreT ? pr.reviewThreads.pageInfo.endCursor : null;
    rCursor = moreR ? pr.reviews.pageInfo.endCursor : null;
    if (!moreT && !moreR) break;
  }

  const threads = rawThreads.map((t) => {
    const comments = t.comments?.nodes || [];
    const first = comments[0] || {};
    const marker = parseDebateInlineMarker(first.body);
    const authorLogin = first.author?.login || "";
    const authorBot = first.author?.__typename === "Bot" || authorLogin.endsWith("[bot]");
    const isPrAuthor = authorLogin !== "" && authorLogin === prMeta.pr_author;
    return {
      thread_id: t.id,
      reply_to: first.databaseId || null,
      path: t.path,
      line: t.line || t.originalLine || null,
      resolved: Boolean(t.isResolved),
      outdated: Boolean(t.isOutdated),
      author: authorLogin,
      author_bot: authorBot,
      author_is_pr_author: isPrAuthor,
      debate_review: Boolean(marker),
      ...(marker || {}),
      comment_count: t.comments?.totalCount || comments.length,
      url: first.url || "",
      comments: comments.map((c) => ({
        id: c.databaseId,
        author: c.author?.login || "",
        body: c.body || "",
        created_at: c.createdAt,
      })),
    };
  });

  // Drop empty zero-byte COMMENTED reply wrappers so top-level reviews remain clean
  const reviews = rawReviews
    .filter((r) => (r.body || "").trim().length > 0 || r.state !== "COMMENTED")
    .map((r) => {
      const marker = parseDebateSummaryMarker(r.body);
      const authorLogin = r.author?.login || "";
      return {
        review_id: r.databaseId,
        state: r.state,
        author: authorLogin,
        author_bot: r.author?.__typename === "Bot" || authorLogin.endsWith("[bot]"),
        commit_id: r.commit?.oid || null,
        submitted_at: r.submittedAt,
        debate_review: Boolean(marker),
        ...(marker || {}),
        body: r.body || "",
      };
    });

  const unresolvedReviewer = threads.filter((t) => !t.resolved && (t.author_bot || t.debate_review));
  const humanUnresolved = threads.filter((t) => !t.resolved && !t.author_bot && !t.debate_review);

  return {
    forge: "github",
    ...prMeta,
    capabilities: { review_commit_id: true, resolve_threads: true },
    totals: {
      raw_threads: threads.length,
      raw_reviews: reviews.length,
      unresolved_reviewer_threads: unresolvedReviewer.length,
      human_unresolved_threads: humanUnresolved.length,
    },
    threads,
    reviews,
    harvested_at: new Date().toISOString(),
  };
}

function cmdHarvest(positional, flags) {
  const prNumber = Number(positional[0] || flags.pr);
  if (!prNumber || Number.isNaN(prNumber)) {
    console.error("Usage: swarm-threads.mjs harvest <pr-number> [--repo-dir <dir>] [--out <file.json>]");
    process.exit(1);
  }
  const repoDir = path.resolve(flags["repo-dir"] || process.cwd());
  const info = detectForge(repoDir);
  if (info.forge !== "github") {
    console.error(`Forge "${info.forge}" harvesting requires glab API support; run glab api projects/${encodeURIComponent(info.project)}/merge_requests/${prNumber}/discussions`);
    process.exit(1);
  }
  const result = harvestGitHub(info, prNumber, repoDir);
  const outJSON = JSON.stringify(result, null, 2);
  if (flags.out) {
    fs.mkdirSync(path.dirname(path.resolve(flags.out)), { recursive: true });
    fs.writeFileSync(flags.out, outJSON, "utf8");
  }
  console.log(outJSON);
}

function cmdDiffRounds(flags) {
  if (!flags.prev || !flags.curr) {
    console.error("Usage: swarm-threads.mjs diff-rounds --prev <r1.json> --curr <r2.json>");
    process.exit(1);
  }
  const prev = readJSON(flags.prev);
  const curr = readJSON(flags.curr);
  const prevMap = new Map((prev.threads || []).map((t) => [t.thread_id, t]));
  const newThreads = [];
  const bumpedThreads = [];
  for (const t of curr.threads || []) {
    const old = prevMap.get(t.thread_id);
    if (!old) newThreads.push(t);
    else if ((t.comment_count || 0) > (old.comment_count || 0)) bumpedThreads.push(t);
  }
  console.log(
    JSON.stringify(
      {
        prev_head: prev.head,
        curr_head: curr.head,
        new_threads_count: newThreads.length,
        bumped_threads_count: bumpedThreads.length,
        curr_totals: curr.totals,
        new_threads: newThreads,
        bumped_threads: bumpedThreads,
      },
      null,
      2,
    ),
  );
}

function cmdReply(flags) {
  const prNumber = Number(flags.pr);
  const replyTo = flags["reply-to"];
  const bodyFile = flags["body-file"];
  if (!prNumber || !replyTo || !bodyFile || !fs.existsSync(bodyFile)) {
    console.error("Usage: swarm-threads.mjs reply --pr <N> --reply-to <id> --body-file <file> [--resolve <thread_id>]");
    process.exit(1);
  }
  const repoDir = path.resolve(flags["repo-dir"] || process.cwd());
  const info = detectForge(repoDir);
  const body = fs.readFileSync(bodyFile, "utf8").replace(/^\uFEFF/, "");
  if (info.forge !== "github") {
    console.error("Use glab api for GitLab replies.");
    process.exit(1);
  }
  const replyOut = run(
    "gh",
    ["api", "--method", "POST", `repos/${info.owner}/${info.repo}/pulls/${prNumber}/comments/${replyTo}/replies`, "-f", `body=${body}`],
    repoDir,
  );
  let resolvedOut = null;
  if (flags.resolve) {
    resolvedOut = run(
      "gh",
      [
        "api",
        "graphql",
        "-f",
        "query=mutation($t:ID!){ resolveReviewThread(input:{threadId:$t}){ thread{ id isResolved } } }",
        "-F",
        `t=${flags.resolve}`,
      ],
      repoDir,
    );
  }
  console.log(JSON.stringify({ replied: true, reply: JSON.parse(replyOut), resolved: resolvedOut ? JSON.parse(resolvedOut) : null }, null, 2));
}

function cmdComment(flags) {
  const prNumber = Number(flags.pr);
  const bodyFile = flags["body-file"];
  if (!prNumber || !bodyFile || !fs.existsSync(bodyFile)) {
    console.error("Usage: swarm-threads.mjs comment --pr <N> --body-file <file>");
    process.exit(1);
  }
  const repoDir = path.resolve(flags["repo-dir"] || process.cwd());
  const info = detectForge(repoDir);
  const body = fs.readFileSync(bodyFile, "utf8").replace(/^\uFEFF/, "");
  const out = run(
    "gh",
    ["api", "--method", "POST", `repos/${info.owner}/${info.repo}/issues/${prNumber}/comments`, "-f", `body=${body}`],
    repoDir,
  );
  console.log(out);
}

const { cmd, positional, flags } = parseArgs(process.argv.slice(2));
if (cmd === "harvest") cmdHarvest(positional, flags);
else if (cmd === "diff-rounds") cmdDiffRounds(flags);
else if (cmd === "reply") cmdReply(flags);
else if (cmd === "comment") cmdComment(flags);
else {
  console.error("Usage: swarm-threads.mjs <harvest|diff-rounds|reply|comment> [options]");
  process.exit(2);
}
