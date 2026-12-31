/* Finding employers: the web index is asked, answers are kept, and each board is
   looked through once. No network; the answers are shaped like the real ones.
   Run: npm test */
import fs from "fs";
import os from "os";
import path from "path";
import { boardOf, boardsIn, boardStats, explore, initBoards, keyOf, liveBoards, nameFrom, refresh } from "../server/boards.js";
import { getCache, initCache, pollAll } from "../server/jobs.js";
import { parseBoardUrl, sanitizeBoard } from "../server/boardLink.js";
import { kindOf } from "../client/rules/kinds.js";

let pass = 0, fail = 0;
const eq = (label, got, want) => { const a = JSON.stringify(got), b = JSON.stringify(want); if (a === b) { pass++; console.log("  ok   " + label); } else { fail++; console.log("  FAIL " + label + ": got " + String(a).slice(0, 500) + ", wanted " + String(b).slice(0, 500)); } };
const T = "2026-12-28", tools = { parse: parseBoardUrl, clean: sanitizeBoard }, dir = fs.mkdtempSync(path.join(os.tmpdir(), "boards-")); initBoards(dir);
const line = (u) => JSON.stringify({ url: u });

console.log("addresses");
eq("each vendor's shape, once, without the vendor's own pages", [...boardsIn([
  "https://boards.greenhouse.io/acme/jobs/123", "https://boards.greenhouse.io/acme", "https://boards.greenhouse.io/embed/job_app?for=birchco&token=9", "https://boards.greenhouse.io/robots.txt", "http://jobs.lever.co/cedar-health/abc/apply", "https://jobs.ashbyhq.com/Dune", "https://jobs.smartrecruiters.com/ElmGroup/743", "https://apply.workable.com/fern/j/ABC/", "https://apply.workable.com/robots.txt",
  "https://grove.recruitee.com/o/analyst", "https://heron.applytojob.com/apply/x", "https://www.applytojob.com/", "https://iris.wd5.myworkdayjobs.com/en-US/External/job/1", "https://iris.wd5.myworkdayjobs.com/wday/cxs/x"].map(line).join("\n"), tools)],
["greenhouse:acme", "greenhouse:birchco", "lever:cedar-health", "ashby:dune", "smartrecruiters:ElmGroup", "workable:fern", "recruitee:grove", "jazzhr:heron", "workday:iris:wd5:External"]);
eq("nothing that could point somewhere else", [...boardsIn('https://169.254.169.254/x\nhttps://boards.greenhouse.io/../../etc\n<html>slow down</html>', tools)], []);
eq("a key goes there and back", ["workday:iris:wd5:External", "lever:cedar-health"].map((k) => keyOf(boardOf(k))), ["workday:iris:wd5:External", "lever:cedar-health"]);
eq("a name until there is a better one", ["cedar-health", "birchcoinc", "Dune"].map(nameFrom), ["Cedar Health", "Birchco", "Dune"]);

console.log("asking");
{
  const asked = []; let slow = 1;
  const get = async (u) => {
    asked.push(u); const ok = (t) => ({ ok: true, status: 200, text: async () => t });
    if (u.endsWith("collinfo.json")) return ok(JSON.stringify([{ id: "CC-MAIN-2026-51", "cdx-api": "https://index.commoncrawl.org/CC-MAIN-2026-51-index" }]));
    if (/lever/.test(u)) return slow-- > 0 ? { ok: false, status: 503 } : /showNum/.test(u) ? ok('{"pages": 1, "pageSize": 5, "blocks": 2}') : ok(line("https://jobs.lever.co/cedar-health"));
    if (!/boards\.greenhouse|job-boards/.test(u)) return { ok: false, status: 404 };
    return ok(/showNum/.test(u) ? '{"pages": 2, "pageSize": 5, "blocks": 9}' : /page=0/.test(u) ? [line("https://boards.greenhouse.io/acme"), line("https://boards.greenhouse.io/birchco")].join("\n") : line("https://boards.greenhouse.io/fernco"));
  };
  eq("every page of every vendor, trying again when told to wait", (({ added, known }) => [added, known])(await refresh(T, tools, { get, pause: 0 })), [4, 4]);
  const n = asked.length; eq("then not for a month", [(await refresh("2027-01-20", tools, { get, pause: 0 })).skipped, asked.length - n], [true, 0]);
  initBoards(dir); eq("kept on disk", boardStats().known, 4);
}
console.log("looking");
{
  const open = { acme: [["Web Designer", "Raleigh, NC"], ["General Application", "Raleigh, NC"]], birchco: [["Future Openings", "Cleveland, OH"]], fernco: [["Math Teacher", "Denver, CO"]] }, seen = [];
  const how = { titles: async (b) => { seen.push(b.token); if (!open[b.token]) throw new Error("https://x -> 404"); return { name: b.token === "acme" ? "Acme Health" : "", jobs: open[b.token].map(([title, location]) => ({ title, location })) }; }, kind: (j) => kindOf(j.title) };
  eq("each one once", [(await explore(T, how, { pause: 0 })).hits, seen.length], [2, 4]);
  const live = (...k) => liveBoards(new Set(k)).map((b) => b.company).sort(); eq("only the ones with work somebody wants are read", [live("design", "teaching"), live("design"), live("food"), live()], [["Acme Health", "Fernco"], ["Acme Health"], [], []]);
  seen.length = 0; await explore("2026-12-29", how, { pause: 0 }); eq("nobody twice in a row", seen, []);
  await explore("2027-02-20", how, { pause: 0 }); eq("another look later, and gone twice is gone", [seen.sort(), boardStats().known], [["acme", "birchco", "cedar-health", "fernco"], 3]);
}
{
  initBoards(fs.mkdtempSync(path.join(os.tmpdir(), "boards-")));
  const r = await refresh(T, tools, { get: async (u) => (u.endsWith("json") ? { ok: true, text: async () => '[{"cdx-api":"https://index.commoncrawl.org/X-index"}]' } : { ok: false, status: 500 }), pause: 0 }); eq("an index that is down is tried again next time", [r.known, /500/.test(r.trouble), boardStats().at], [0, true, null]);
}
console.log("reading");
{
  const at = fs.mkdtempSync(path.join(os.tmpdir(), "boards-")); fs.writeFileSync(path.join(at, "boards.json"), JSON.stringify({ at: T, b: { "greenhouse:acme": { day: T, k: { design: 1 }, name: "Acme Health" }, "greenhouse:quietco": { day: T } } })); initCache(at);
  const real = globalThis.fetch, asked = new Set(); let now = 0, most = 0;
  globalThis.fetch = async (u) => { asked.add(String(u)); most = Math.max(most, ++now); await new Promise((r) => setTimeout(r, 5)); now--; const job = (id, title) => ({ id, title, absolute_url: "https://boards.greenhouse.io/acme/jobs/" + id, location: { name: "Raleigh, NC" }, updated_at: T, content: "Layouts and icons." }); return /\/acme\//.test(u) ? { ok: true, json: async () => ({ jobs: [job(1, "Web Designer"), job(2, "Line Cook")] }) } : { ok: false, status: 500 }; };
  await pollAll([], null, ["design"]); globalThis.fetch = real;
  const c = getCache(); eq("found employers are polled with the rest, a few at a time", [c.jobs.map((j) => [j.company, j.title]), !!c.sources["Acme Health"]?.ok, [...asked].some((u) => /quietco/.test(u)), most > 1 && most <= 4], [[["Acme Health", "Web Designer"]], true, false, true]);
}
console.log("\n" + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
