/* Projects: plans, questions, and ideas nobody has to act on. */
import { addDays, num } from "../days.js";
import { day, drop, find, id, list, no, obj, optional, room, text } from "./tools.js";

const work = (d) => { const w = obj(d, "work"); for (const k of ["projects", "goals", "notes", "usage", "launchpad", "repos"]) list(w, k); return w; };

export default {
  step(d, a, today) {                                       // tick a piece of a plan off
    const p = find(work(d).projects, a.id), x = p.tracks?.[a.track]?.items?.[a.item];
    if (!x) no("That step no longer exists. Refresh the page.", 404);
    x.done = !!a.done; if (x.done) x.at = today; else delete x.at;
  },
  addStep(d, a) {
    const p = find(work(d).projects, a.id), tr = list(p, "tracks");
    if (!tr.length) tr.push({ name: "The plan", items: [] });
    const t = tr.find((x) => !(x.items || []).length || (x.items || []).some((y) => !y.done)) || tr[tr.length - 1];
    room(list(t, "items"), 200).push({ t: text(a.t, 200, "the step") });
  },
  project(d, a) {
    const p = find(work(d).projects, a.id);
    if (a.next !== undefined) p.next = optional(a.next, 200);
    if (a.repo !== undefined) { const r = optional(a.repo, 140).replace(/^https:\/\/github\.com\//, "").replace(/\/$/, ""); if (r && !/^[\w.-]+\/[\w.-]+$/.test(r)) no("A repo looks like owner/name."); p.repo = r; }
    if (a.status !== undefined) { if (!["active", "back", "dream", "done"].includes(a.status)) no("Unknown status."); p.status = a.status; }
  },
  addProject(d, a) { room(work(d).projects, 60).push({ id: id(), name: text(a.n, 60, "a name"), status: "active", repo: "", alloc: 20, next: optional(a.next, 200), tracks: [] }); },
  goal(d, a, today) {
    const g = find(work(d).goals, a.id);
    if (a.done !== undefined) { g.done = !!a.done; if (g.done) g.at = today; else delete g.at; }
    if (a.date !== undefined) g.date = day(a.date);
  },
  answer(d, a, today) { const q = find(list(work(d), "asks"), a.id); q.answer = text(a.answer, 200, "an answer"); q.on = today; },
  later(d, a, today) { const l = obj(work(d), "later"); for (const k of Object.keys(l)) if (l[k] <= today) delete l[k]; l[String(a.id).slice(0, 160)] = addDays(today, Math.max(1, Math.min(60, Math.round(num(a.days)) || 2))); },
  /* something to hand Claude the next time there is a session going spare */
  addPrompt(d, a) { room(work(d).launchpad, 200).push({ id: id(), projectId: a.project ? find(d.work.projects, a.project).id : "", text: String(a.t || "").trim().slice(0, 6000) || no("Write what to ask first.") }); },
  dropPrompt(d, a) { drop(work(d), "launchpad", a.id); },
  /* an idea or a bit of feedback, for a project or for none. Until a spec covers it,
     it counts as something the project still has to do */
  addIdea(d, a, today) { room(list(work(d), "ideas"), 1000).unshift({ id: id(), t: text(a.t, 240, "the idea"), on: today, ...(a.project ? { projectId: find(d.work.projects, a.project).id } : {}) }); },
  idea(d, a, today) {
    const x = find(list(work(d), "ideas"), a.id);
    if (a.t !== undefined) x.t = text(a.t, 240, "the idea");
    if (a.project !== undefined) { if (a.project) x.projectId = find(d.work.projects, a.project).id; else delete x.projectId; }
    if (a.done !== undefined) { if (a.done) x.done = today; else delete x.done; }
  },
  dropIdea(d, a) { drop(work(d), "ideas", a.id); },
};
