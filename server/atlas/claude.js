/* A door for Claude, so what you tell it goes straight onto your own server and
   never near a file in a repo. It speaks MCP, the way Claude talks to other apps:
   you add one private link as a connector, and any chat can look at Atlas or put
   things in it.

   It can look, add, and take back what it added. There is no way to delete, no way
   to move money, and no bank key, password or address in anything it reads. Money
   is left out altogether unless you allow it. Pure: a message in, an answer out. */
import { act } from "./act.js";
import { gridOf } from "./claudeLines.js";

export const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const SECTIONS = ["today", "calendar", "projects", "career", "life", "money"];
export const TOOLS = [
  { name: "atlas_look", title: "Look at Atlas", description: "What is in the person's Atlas right now. Look before adding, so nothing is added twice and names match what is there.", annotations: { readOnlyHint: true, openWorldHint: false },
    inputSchema: { type: "object", properties: { section: { type: "string", enum: SECTIONS, description: "today is a short summary of everything" } }, required: ["section"], additionalProperties: false } },
  { name: "atlas_add", title: "Add to Atlas", description: "Put things into Atlas, or update a project or job that is already there by using the same name. Only add what the person said or clearly asked for, and never guess a date.\n\n" + gridOf, annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    inputSchema: { type: "object", properties: { lines: { type: "string", maxLength: 60000, description: "One thing on each line, fields separated by |" } }, required: ["lines"], additionalProperties: false } },
  { name: "atlas_undo", title: "Undo in Atlas", description: "Take back the last thing atlas_add did.", annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false }, inputSchema: { type: "object", properties: {}, additionalProperties: false } },
];

const cut = (l, n) => (l || []).slice(0, n), some = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== "" && v != null && v !== false && !(Array.isArray(v) && !v.length)));
/* the parts of what the screens show that somebody helping would need, and no more */
export function lookAt(v, section, money) {
  const P = {
    calendar: () => ({ coming: cut(v.calendar.rows.filter((e) => e.on >= v.day && (money || e.k !== "money")), 40).map((e) => some({ what: e.t, on: e.on, at: e.at })), deadlines: cut(v.calendar.far, 40).map((e) => some({ what: e.t, on: e.on, at: e.at })), classes: (v.calendar.courses || []).map((c) => c.n) }),
    projects: () => ({ projects: cut(v.projects.yard.rows, 40).map((p) => some({ name: p.n, next: p.next, state: p.who, done: p.sq.all ? `${p.sq.done} of ${p.sq.all}` : "", specs: p.specs.filter((x) => x.a < x.b).slice(0, 12).map((x) => some({ spec: x.n, done: `${x.a} of ${x.b}`, left: x.left })) })), ideas: cut(v.projects.ideas.rows.filter((i) => !i.done), 200).map((i) => some({ idea: i.t, project: i.p })) }),
    career: () => ({ jobs: cut(v.career.road.rows, 60).map((j) => some({ company: j.co, role: j.role, stage: ["saved", "applied", "talking", "interview", "offer"][j.stage], next: j.say, on: j.next, city: j.city })), certs: cut(v.career.prep.certs, 20).map((c) => some({ name: c.n, status: c.status, exam: c.exam })) }),
    life: () => ({ birthdays: cut(v.life.birthdays.rows, 60).map((b) => some({ who: b.n, on: b.on, gift: b.gift, got: b.got })), trips: cut(v.life.trips, 12).map((t) => some({ what: t.n, on: t.on, todo: (t.todo || []).filter((x) => !x.done).map((x) => x.t) })), habits: cut(v.life.habits, 20).map((h) => h.n), upkeep: cut(v.life.upkeep, 30).map((u) => some({ what: u.n, dueIn: u.in })) }),
    money: () => (money ? { month: some({ cash: v.money.month.cash, billsLeft: v.money.month.owed, payday: v.money.month.pay?.on || v.money.month.pay }), bills: cut(v.money.bills.rows, 40).map((b) => some({ name: b.n, amount: b.v, on: b.on, paid: b.paid })) } : { note: "Money is turned off for Claude. The person can allow it in Settings, Connect Claude." }),
    today: () => ({ next: v.home.next ? some({ what: v.home.next.t, on: v.home.next.on, at: v.home.next.at }) : "nothing coming up", activeProjects: v.projects.yard.rows.filter((p) => p.who !== "done" && p.who !== "rest").map((p) => p.n), jobsInProgress: v.career.road.rows.filter((j) => j.stage > 1).map((j) => j.co), nextTrip: v.life.trips[0]?.n || "" }),
  };
  return { today: v.day, ...P[section]() };
}
export const addLines = (d, lines, today) => act(d, { type: "fill", text: String(lines || "") }, today) || "Added";

/* One message. do_ is how the server looks, adds and takes back. */
export async function answer(m, do_) {
  const ok = (result) => ({ jsonrpc: "2.0", id: m.id, result }), no = (code, message) => ({ jsonrpc: "2.0", id: m?.id ?? null, error: { code, message } });
  if (!m || typeof m !== "object" || Array.isArray(m) || m.jsonrpc !== "2.0" || typeof m.method !== "string") return no(-32600, "Not a message this understands.");
  /* a notification wants no answer */
  if (m.id === undefined) return null;
  if (m.method === "initialize") return ok({ protocolVersion: VERSIONS.includes(m.params?.protocolVersion) ? m.params.protocolVersion : VERSIONS[0], capabilities: { tools: {} }, serverInfo: { name: "atlas", title: "Atlas", version: "1.0.0" }, instructions: "The person's own home for projects, career, calendar and life. Look first, then add. What you read here is private: never copy it into code, commits, issues or anything public." });
  if (m.method === "ping") return ok({});
  if (m.method === "tools/list") return ok({ tools: TOOLS });
  if (m.method !== "tools/call") return no(-32601, "Nothing here does that.");
  const a = m.params?.arguments || {}, say = (t, isError) => ok({ content: [{ type: "text", text: typeof t === "string" ? t : JSON.stringify(t) }], ...(isError ? { isError: true } : {}) });
  try {
    if (m.params?.name === "atlas_look") return SECTIONS.includes(a.section) ? say(await do_.look(a.section)) : say("Pick one of: " + SECTIONS.join(", "), true);
    if (m.params?.name === "atlas_add") return say(await do_.add(a.lines));
    if (m.params?.name === "atlas_undo") return say(await do_.undo());
    return no(-32602, "No such tool.");
  } catch (e) { return say(e.mine ? e.message : "Something went wrong. Nothing was changed.", true); }
}
