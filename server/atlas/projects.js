/* What the four tabs of Projects show. */
import { headline } from "../../client/rules/workLogic.js";
import { addDays, daysBetween, isDay, num } from "./days.js";
import { stageOf } from "./career.js";
import { mailAsks } from "./mail.js";

const branches = (w) => (w.sessions?.repos || []).flatMap((r) => (r.branches || []).map((b) => ({ ...b, repo: r.repo })));
const ago = (iso, now) => { const h = (now - Date.parse(iso)) / 3600e3; return !Number.isFinite(h) ? "" : h < 1 ? "in the last hour" : h < 24 ? Math.round(h) + (Math.round(h) === 1 ? " hour ago" : " hours ago") : Math.round(h / 24) === 1 ? "yesterday" : Math.round(h / 24) + " days ago"; };
const safe = (u) => (/^https:\/\/github\.com\//.test(u || "") ? u : "");

/* ---------- under way ---------- */
/* A square for everything there is to do. Done is done. In a spec, or a step of a
   plan, is written down and waiting. An idea or a bit of feedback is something no
   spec covers yet, and it counts against the percentage all the same: a finished
   spec is not a finished project. */
const boards = (w) => new Map((w.sessions?.repos || []).map((r) => [r.repo.toLowerCase(), r]));
export function squares(p, repo, ideas) {
  const specs = (repo?.specs || []).filter((s) => num(s.b) > 0), steps = (p.tracks || []).flatMap((t) => t.items || []);
  const done = specs.reduce((s, x) => s + Math.min(num(x.a), num(x.b)), 0) + steps.filter((x) => x.done).length + ideas.filter((x) => x.done).length;
  const all = specs.reduce((s, x) => s + num(x.b), 0) + steps.length + ideas.length, loose = ideas.filter((x) => !x.done).length;
  return { done, spec: all - done - loose, loose, all, pct: all ? Math.floor((done / all) * 100) : null };
}
function course(p) {
  const tracks = p.tracks || [], h = headline(p), t = tracks.find((x) => x.name === h.track), items = t?.items || [];
  const a = items.filter((x) => x.done).length, b = items.length;
  return b > 12 ? { a: Math.round((a / b) * 12), b: 12, real: [a, b] } : { a, b, real: [a, b] };
}
export function yardView(d, today, now = Date.now()) {
  const w = d.work || {}, all = branches(w), ask = callsView(d, today, now).rows, at = boards(w), mineOf = (id) => (w.ideas || []).filter((x) => x.projectId && String(x.projectId) === String(id));
  const rows = (w.projects || []).filter((p) => p.status !== "dream").map((p) => {
    const mine = all.filter((b) => p.repo && b.repo?.toLowerCase() === p.repo.toLowerCase() && !b.merged).sort((x, y) => String(y.lastCommitAt || "").localeCompare(String(x.lastCommitAt || "")));
    const last = mine[0], working = last && now - Date.parse(last.lastCommitAt) < 864e5, waits = ask.filter((c) => c.from === p.name).length;
    const h = headline(p), c = course(p), board = p.repo ? at.get(p.repo.toLowerCase()) : null, ideas = mineOf(p.id), log = [...(board?.commits || [])].sort((x, y) => String(y.at).localeCompare(String(x.at))), top = log[0], open = (p.tracks || []).find((t) => t.name === h.track);
    return { id: p.id, n: p.name, who: p.status === "done" ? "done" : p.status === "back" ? "rest" : waits ? "you" : working ? "claude" : "open", waits, ...c, sq: squares(p, board, ideas),
      specs: (board?.specs || []).map((s) => ({ n: s.n || "Plan", a: Math.min(num(s.a), num(s.b)), b: num(s.b), over: !!s.over, left: (s.left || []).slice(0, 8) })).sort((x, y) => (x.a === x.b) - (y.a === y.b) || y.a / y.b - x.a / x.b),
      loose: ideas.map((x) => ({ id: x.id, t: x.t, done: !!x.done })), log: log.slice(0, 12).map((x) => ({ t: x.t, when: ago(x.at, now) })), track: h.track || "", next: p.next || "",
      todo: (open?.items || []).map((x, i) => ({ i, t: x.t || x.name || "", done: !!x.done })).filter((x) => x.t && !x.done).slice(0, 5), t: (p.tracks || []).indexOf(open), repo: p.repo ? safe("https://github.com/" + p.repo) : "",
      /* what was pushed last, on a session's branch or straight to the main one */
      last: top && (!last || Date.parse(top.at) > Date.parse(last.lastCommitAt)) ? { say: top.t, when: ago(top.at, now), url: safe(last?.pr?.state === "open" ? last.pr.url : p.repo ? `https://github.com/${p.repo}/commits` : ""), pr: last?.pr?.state === "open" ? last.pr.number : 0 } : last ? { say: last.lastCommit || "", when: ago(last.lastCommitAt, now), url: safe(last.pr?.state === "open" ? last.pr.url : last.url), pr: last.pr?.state === "open" ? last.pr.number : 0 } : null };
  });
  const order = { you: 0, claude: 1, open: 2, rest: 3, done: 4 };
  return { rows: rows.sort((a, b) => order[a.who] - order[b.who]), dreams: (w.projects || []).filter((p) => p.status === "dream").map((p) => p.name), hid: (w.sessions?.repos || []).filter((r) => /GITHUB_TOKEN/.test(r.error || "")).map((r) => r.repo),
    repos: [...new Set([...(w.repos || []), ...(w.projects || []).map((p) => p.repo).filter(Boolean)])].length, checked: w.sessions?.fetchedAt || null };
}

/* ---------- your call ---------- */
/* Everything that is stuck until you say something, from every corner of the
   app, as a question with answers that do something. */
export function callsView(d, today, now = Date.now()) {
  const w = d.work || {}, later = w.later || {}, out = [], name = Object.fromEntries((w.projects || []).map((p) => [p.id, p.name]));
  const repo = Object.fromEntries((w.projects || []).filter((p) => p.repo).map((p) => [p.repo.toLowerCase(), p.name]));
  const add = (id, from, q, why, o) => { if (!(isDay(later[id]) && later[id] > today)) out.push({ id, from, q, why, o }); };
  const wait = (days, t = "Not now") => ({ t, quiet: true, do: { type: "later", days } });

  for (const m of mailAsks(d)) add(m.id, "Career", m.q, m.why, m.o);
  for (const x of d.career?.settings?.applyQueue || []) if (x.state === "blocked") add("q:" + x.id, "Career", x.company + " needs an answer for your application", x.note2 || "Open the form to see the question.",
    [{ t: "Answered", do: { type: "queue", id: x.id, state: "approved" } }, { t: "Skip", quiet: true, do: { type: "queue", id: x.id, state: "gone" } }]);
  for (const a of d.career?.apps || []) {
    const s = stageOf(a);
    if (s >= 1 && isDay(a.nextDate) && a.nextDate < today) add("a:" + a.id + a.nextDate, "Career", "Any update from " + a.company + "?", (a.nextNote || "The next step") + " was " + (daysBetween(a.nextDate, today) === 1 ? "yesterday" : daysBetween(a.nextDate, today) + " days ago") + ".",
      [...(s < 4 ? [{ t: "Next round", do: { type: "app", id: a.id, stage: s + 1 } }] : []), { t: "Still waiting", quiet: true, do: { type: "app", id: a.id, next: "" } }, { t: "Rejected", quiet: true, do: { type: "app", id: a.id, over: true } }]);
    else if (s === 1 && isDay(a.dateApplied) && daysBetween(a.dateApplied, today) >= 30 && !isDay(a.nextDate)) add("s:" + a.id, "Career", "Close out " + a.company + "?", "You applied " + daysBetween(a.dateApplied, today) + " days ago with no reply.",
      [{ t: "Close", do: { type: "app", id: a.id, over: true } }, wait(14, "Ask in 2 weeks")]);
  }
  for (const b of branches(w)) if (b.pr?.state === "open") add("pr:" + b.repo + b.pr.number, repo[b.repo?.toLowerCase()] || b.repo.split("/")[1], "Merge this pull request?", (b.lastCommit ? b.lastCommit + ". " : "") + b.aheadBy + (b.aheadBy === 1 ? " change" : " changes") + " waiting" + (num(b.pr.number) ? " in pull request " + b.pr.number : "") + ".",
    [{ t: "View", url: safe(b.pr.url) }, wait(2)]);
  for (const g of w.goals || []) if (isDay(g.date) && g.date < today && !g.done) add("g:" + g.id, name[g.projectId] || "Projects", "Did you finish \"" + g.t + "\"?", "It was due " + (daysBetween(g.date, today) === 1 ? "yesterday" : daysBetween(g.date, today) + " days ago") + ".",
    [{ t: "Yes", do: { type: "goal", id: g.id, done: true } }, { t: "Push a week", quiet: true, do: { type: "goal", id: g.id, date: addDays(today, 7) } }]);
  for (const a of w.asks || []) if (!a.answer) add("ask:" + a.id, name[a.projectId] || "Projects", a.q, a.why || "", (a.options || ["Yes", "No"]).slice(0, 3).map((t, i) => ({ t, quiet: i > 0, do: { type: "answer", id: a.id, answer: t } })));
  return { rows: out.slice(0, 40), more: Math.max(0, out.length - 40) };
}

/* ---------- this week ---------- */
/* What got finished, day by day: what was pushed to GitHub, plan items ticked
   off and deadlines met. tz is minutes, the way browsers count it. */
export function weekView(d, today, tz = 0) {
  const w = d.work || {}, days = Array.from({ length: 7 }, (_, i) => ({ on: addDays(today, i - 6), n: 0, what: [] })), at = Object.fromEntries(days.map((x) => [x.on, x]));
  const put = (on, what) => { const x = at[on]; if (!x) return; x.n++; if (x.what.length < 6) x.what.push(what); };
  const names = Object.fromEntries((w.projects || []).filter((p) => p.repo).map((p) => [p.repo.toLowerCase(), p.name]));
  const shas = new Set();
  for (const r of w.sessions?.repos || []) for (const c of r.commits || []) {
    if (shas.has(c.sha)) continue; shas.add(c.sha);
    const t = Date.parse(c.at); if (!Number.isFinite(t)) continue;
    put(new Date(t - num(tz) * 60000).toISOString().slice(0, 10), [names[r.repo.toLowerCase()] || r.repo.split("/")[1], c.t]);
  }
  for (const p of w.projects || []) for (const t of p.tracks || []) for (const x of t.items || []) if (x.done && isDay(x.at)) put(x.at, [p.name, x.t || x.name || "a step"]);
  for (const g of w.goals || []) if (g.done && isDay(g.at)) put(g.at, ["", g.t]);
  return { days, total: days.reduce((s, x) => s + x.n, 0), linked: (w.sessions?.repos || []).length > 0 };
}
/* Everything that was pushed lately, newest first, whichever project it was for. */
export function feedView(d, today, now = Date.now()) {
  const w = d.work || {}, name = Object.fromEntries((w.projects || []).filter((p) => p.repo).map((p) => [p.repo.toLowerCase(), p.name])), seen = new Set(), out = [];
  for (const r of w.sessions?.repos || []) for (const c of r.commits || []) { if (seen.has(c.sha) || !Number.isFinite(Date.parse(c.at))) continue; seen.add(c.sha); out.push({ t: c.t, p: name[r.repo.toLowerCase()] || r.repo.split("/")[1] || r.repo, at: c.at }); }
  return out.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 60).map((x) => ({ t: x.t, p: x.p, when: ago(x.at, now), live: now - Date.parse(x.at) < 36e5 }));
}
export function ideasView(d) {
  const w = d.work || {}, name = Object.fromEntries((w.projects || []).map((p) => [p.id, p.name]));
  return { rows: (w.ideas || []).map((x) => ({ id: x.id, t: x.t, on: x.on || null, pid: name[x.projectId] ? x.projectId : "", p: name[x.projectId] || "", done: !!x.done })), prompts: (w.launchpad || []).filter((x) => x.text).map((x) => ({ id: x.id, t: x.text.slice(0, 6000), p: name[x.projectId] || "" })) };
}
export const projectsView = (d, today, tz) => ({ yard: yardView(d, today), calls: callsView(d, today), week: weekView(d, today, tz), feed: feedView(d, today), ideas: ideasView(d) });
