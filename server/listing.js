/* A job board's list, copied out of the browser as text, for boards that can't be
   read any other way. A table arrives as cells split by tabs or new lines. The date
   is the one thing every row has, so it is the anchor: everything since the last
   date belongs to this row. Rows that can't be read are counted, not dropped quietly.
   Pure. */
import { kindOf } from "../client/rules/kinds.js";

const MON = "Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec";
const DATE_RE = new RegExp("\\b(" + MON + ")[a-z]*\\.? (\\d{1,2}),? (20\\d{2})\\b|\\b(\\d{1,2})/(\\d{1,2})/(20\\d{2})\\b", "i");
const LOC_RE = /([A-Z][A-Za-z.'\- ]{1,40}?)\s*,\s*([A-Z]{2}|[A-Z][a-z]+(?: [A-Z][a-z]+)?)\s*$/;
const toISO = (m) => {
  const p = (n) => String(n).padStart(2, "0");
  if (m[3]) return m[3] + "-" + p(MON.split("|").findIndex((x) => x.toLowerCase() === m[1].slice(0, 3).toLowerCase()) + 1) + "-" + p(m[2]);
  return m[6] + "-" + p(m[4]) + "-" + p(m[5]);
};
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

export function parseListing(text) {
  const cells = String(text || "").split(/[\t\n\r|]+/).map((s) => s.replace(/\s+/g, " ").trim())
    .filter((s) => s && !/^(yes|no|title|location|date posted|employer|organization|company|featured|apply|view|search|-+)$/i.test(s));
  const jobs = [], bad = [];
  let buf = [];
  for (const c of cells) {
    const m = DATE_RE.exec(c);
    if (!m) { buf.push(c); if (buf.length > 12) buf.shift(); continue; }
    const before = c.slice(0, m.index).trim();
    if (before) buf.push(before);
    const li = buf.findLastIndex((x) => LOC_RE.test(x));
    if (li < 1) { if (buf.length) bad.push(buf.join(" ").slice(0, 90)); buf = []; continue; }
    /* title is the line right before the employer when both are there */
    const pre = buf.slice(Math.max(0, li - 2), li);
    const title = pre[0], org = pre[1] || "";
    jobs.push({ title: title.slice(0, 140), company: org.slice(0, 90), location: buf[li].replace(/\s*,\s*/g, ", "), posted: toISO(m) });
    buf = [];
  }
  return { jobs, bad };
}

/* The kinds asked for, with ids that stay the same, so pasting next week's page
   updates the list instead of doubling it. */
export function fromPaste(text, kinds, seen = new Date().toISOString().slice(0, 10)) {
  const { jobs, bad } = parseListing(text), kept = [], skipped = [];
  for (const j of jobs) {
    const family = kindOf(j.title);
    if (!kinds.includes(family)) { skipped.push(j); continue; }
    kept.push({ ...j, id: "pasted:" + slug(j.title + " " + j.company + " " + j.location), family, seasonal: /\b(seasonal|temporary|temp|intern(?:ship)?s?|part[- ]time)\b/i.test(j.title), seen, source: "pasted" });
  }
  return { kept, skipped: skipped.length, bad };
}
