/* Session Command: every Claude session leaves a claude/* branch on GitHub.
   That makes the sessions visible as plain git data — no integration with
   the sessions themselves, just reading what they pushed.

   The GitHub calls live in fetchSessions(); everything that decides what a
   branch MEANS is a pure function above it, so the tests never touch the
   network. Anonymous calls work for public repos at 60 requests/hour; a
   fine-grained read-only PAT in GITHUB_TOKEN raises that to 5,000 and opens
   the private repos. Such a token only ever covers one owner, so there can be
   several (see tokenOn). Results are cached by the caller — this module fetches
   when asked and not otherwise. */

import { fetchSpecs } from "./specs.js";

const API = "https://api.github.com";

/* A session branch is interesting until it is merged or deleted. How loudly
   it asks for attention is a function of silence, not of age: a branch that
   pushed an hour ago is being worked; six quiet days means someone forgot. */
export function staleness(lastCommitISO, now = Date.now()) {
  const t = Date.parse(lastCommitISO);
  if (!Number.isFinite(t)) return "unknown";
  const days = (now - t) / 86400e3;
  if (days < 1) return "fresh";
  if (days < 5) return "aging";
  return "stale";
}

export function isSessionBranch(name) {
  return /^claude\//.test(name || "");
}

/* One line a human can act on, derived from what git shows. */
export function verdict(b) {
  if (b.merged) return "merged — branch can go";
  if (b.pr && b.pr.state === "open") return "PR open — review it";
  if (b.aheadBy > 0 && !b.pr) return b.aheadBy + " commit" + (b.aheadBy === 1 ? "" : "s") + " with no PR — look or open one";
  if (b.aheadBy === 0) return "nothing beyond " + (b.base || "main") + " — safe to ignore";
  return "look at it";
}

/* One commit, reduced to what the week view needs. Merges are bookkeeping. */
export function weekWork(c, since) {
  const at = c?.commit?.author?.date || c?.commit?.committer?.date, t = String(c?.commit?.message || "").split("\n")[0].slice(0, 90);
  return !at || at < since || !t || /^Merge\b/.test(t) ? null : { sha: String(c.sha).slice(0, 12), at, t };
}

/* GITHUB_TOKEN is one token, or one for each owner: "sam:abc,harbor-games:def".
   One without a name is for everybody who isn't named. */
export function tokenOn(all, owner) {
  let rest;
  for (const x of String(all || "").split(/[\s,]+/).filter(Boolean)) {
    const i = x.indexOf(":");
    if (i < 0) rest = x; else if (x.slice(0, i).toLowerCase() === String(owner).toLowerCase()) return x.slice(i + 1) || undefined;
  }
  return rest;
}

/* The branches somebody pushed to, newest push first, that are still there. */
export function lately(activity, names, base) {
  const there = new Set(names), out = new Set();
  for (const a of [...(Array.isArray(activity) ? activity : [])].sort((x, y) => String(y?.timestamp || "").localeCompare(String(x?.timestamp || "")))) {
    const n = String(a?.ref || "").replace(/^refs\/heads\//, "");
    if (n !== base && there.has(n)) out.add(n);
  }
  return [...out];
}

async function gh(path, token) {
  const headers = { accept: "application/vnd.github+json", "user-agent": "atlas" };
  if (token) headers.authorization = "Bearer " + token;
  const res = await fetch(API + path, { headers });
  if (res.status === 404) return { missing: true };
  if (!res.ok) throw new Error("GitHub " + res.status + " on " + path);
  return res.json();
}

/* Fetch the session picture for one "owner/name" repo. Costs 1 call for the
   branch list plus 2 per claude/* branch (compare + PR lookup), so a repo
   with three session branches is 7 calls. */
export async function fetchRepoSessions(full, tokens, had) {
  const [owner, name] = full.split("/"), token = tokenOn(tokens, owner);
  const meta = await gh(`/repos/${owner}/${name}`, token);
  /* a token that ran out looks the same as a repo that is gone, so what was known stays */
  if (meta.missing) return { repo: full, error: "not visible — private repo needs GITHUB_TOKEN", branches: [], ...(had?.specs ? { specs: had.specs } : {}), ...(had?.commits ? { commits: had.commits } : {}) };
  const base = meta.default_branch || "main";
  const raw = await gh(`/repos/${owner}/${name}/branches?per_page=100`, token);
  /* what was finished this week, wherever it landed: the default branch costs
     one more call, and each session branch's commits come with its comparison */
  const since = new Date(Date.now() - 8 * 86400e3).toISOString(), done = new Map();
  const keep = (l) => { for (const c of Array.isArray(l) ? l : []) { const w = weekWork(c, since); if (w && done.size < 600) done.set(w.sha, w); } };
  keep(await gh(`/repos/${owner}/${name}/commits?since=${since}&per_page=100`, token).catch(() => []));   // an empty repo answers 409
  const out = [];
  for (const br of (Array.isArray(raw) ? raw : []).filter((b) => isSessionBranch(b.name))) {
    const cmp = await gh(`/repos/${owner}/${name}/compare/${base}...${encodeURIComponent(br.name)}`, token);
    const prs = await gh(`/repos/${owner}/${name}/pulls?head=${owner}:${encodeURIComponent(br.name)}&state=all&per_page=1`, token);
    const pr = Array.isArray(prs) && prs[0]
      ? { number: prs[0].number, state: prs[0].state, merged: !!prs[0].merged_at, url: prs[0].html_url }
      : null;
    keep(cmp.commits);
    const head = cmp.commits?.length ? cmp.commits[cmp.commits.length - 1] : null;
    const b = {
      repo: full, base, branch: br.name,
      url: `https://github.com/${full}/tree/${br.name}`,
      aheadBy: cmp.ahead_by ?? 0, behindBy: cmp.behind_by ?? 0,
      lastCommit: head?.commit?.message?.split("\n")[0] || "",
      lastCommitAt: head?.commit?.committer?.date || null,
      pr, merged: !!pr?.merged,
    };
    b.staleness = staleness(b.lastCommitAt || "");
    b.verdict = verdict(b);
    out.push(b);
  }
  /* Not everybody works on main or on claude/ branches. The plan, and what was done
     last, are read from wherever the work has got to: the branch pushed to last, if
     it has everything the main branch has and more, or else the main branch. */
  const names = (Array.isArray(raw) ? raw : []).map((b) => b.name), known = new Map(out.map((b) => [b.branch, b]));
  let live = "";
  for (const n of lately(await gh(`/repos/${owner}/${name}/activity?per_page=100`, token).catch(() => []), names, base).slice(0, 4)) {
    const b = known.get(n), c = b ? { ahead_by: b.aheadBy, behind_by: b.behindBy } : await gh(`/repos/${owner}/${name}/compare/${base}...${encodeURIComponent(n)}?per_page=1`, token).catch(() => ({}));
    if (!b?.merged && c.ahead_by > 0 && c.behind_by === 0) { live = n; break; }
  }
  if (live) keep(await gh(`/repos/${owner}/${name}/commits?sha=${encodeURIComponent(live)}&since=${since}&per_page=100`, token).catch(() => []));
  /* A repo with no plan in it costs one call, and one that can't be read keeps what it had. */
  const specs = await fetchSpecs((path) => gh(path, token), full, live || base, had?.specs).catch(() => had?.specs || []);
  return { repo: full, base, branches: out, commits: [...done.values()].sort((x, y) => y.at.localeCompare(x.at)).slice(0, 200), specs, ...(live ? { live } : {}) };
}

export async function fetchSessions(repos, tokens, was) {
  const results = [];
  for (const full of repos) {
    const had = (was?.repos || []).find((r) => r?.repo === full);
    try { results.push(await fetchRepoSessions(full, tokens, had)); }
    catch (e) { results.push({ repo: full, error: e.message, branches: [], ...(had?.specs ? { specs: had.specs } : {}), ...(had?.commits ? { commits: had.commits } : {}) }); }
  }
  return { fetchedAt: new Date().toISOString(), repos: results };
}
