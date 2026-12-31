/* Job mail, read for what it means: they got it, they said no, they want to talk,
   there is a test to take, there is an offer. Pure: messages and the data file in,
   and what was done out. Mail is written by strangers, so all it can ever do is
   move an application along or add one, none of its words are kept except the
   company and the title, every change can be taken back, and anything it isn't
   sure of becomes a question. */
import career from "./act/career.js";
import { list, no, obj } from "./act/tools.js";
import { addDays, daysBetween, isDay } from "./days.js";
import { stageOf } from "./career.js";
import { back, undo } from "./undo.js";

const low = (s) => String(s ?? "").toLowerCase().replace(/&/g, " and ").replace(/['’]/g, "").replace(/\b(inc|llc|corp|corporation|co|ltd|the|company)\b\.?/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
/* "if you are selected we will schedule an interview" is in every receipt there is,
   and says nothing about you */
const MAYBE = /\b(if|unless|whether|in the event)\b[^.!?]{0,90}\b(you|your|selected|qualif\w+|match\w*|interest\w*|fit|we)\b|^\s*should (you|your|we)\b|\bmay (contact|reach|be contacted|request)\b|\bwill (be in touch|contact|reach out)\b/i;
const NOISE = /job alert|jobs? (?:you may|for you|picked|near)|recommended jobs?|new jobs?\b|similar jobs?|(?:is|are) hiring|viewed your|newsletter|digest|webinar|career fair|finish your application|complete your (?:profile|application)|incomplete application|verify your|verification code|security code|password|how did we do|feedback survey/i;
const NO = /not (?:be )?(?:mov|proceed|advanc|continu)\w* (?:forward |ahead |on )?(?:with )?|(?:move|moving|proceed|proceeding|pursue|pursuing|go|going) (?:forward |ahead )?(?:with )?other (?:candidates|applicants)|(?:other|another) (?:candidate|applicant)s?[^.!?]{0,60}(?:more closely|better|closer)|decided to (?:pursue|proceed|move)[^.!?]{0,40}other|no longer (?:under consideration|being considered|considering)|not (?:been )?selected|(?:position|role|requisition|job)[^.!?]{0,40}(?:has been|was|is) (?:filled|closed|cancell?ed)|unable to (?:offer you|move forward)|regret to inform|will not be (?:moving|proceeding|advancing)|won['’]t be moving/i;
const OFFER = /(?:pleased|excited|happy|thrilled|delighted) to (?:extend|offer you|make you)|(?:extend|extending) (?:you )?an? (?:formal |official |job )?offer|\boffer letter\b|your offer from/i;
const TEST = /\b(?:online |skills? |technical |coding )?assessment\b|coding (?:challenge|test)|take[- ]home|hackerrank|codility|codesignal|pymetrics|hirevue/i;
const TALK = /(?:schedule|set up|arrange|book|invite you (?:to|for)|invitation:?|confirm\w*|like to (?:speak|chat|talk|meet|connect))[^.!?]{0,80}(?:interview|call|screen|conversation|chat|meet|speak|connect|talk|discuss)|like to (?:speak|chat|talk|meet|connect) with you|(?:your|upcoming) (?:\w+ ){0,3}(?:interview|phone screen)|phone screen|your availability|what times? work|times? that works?|calendly\.com|goodtime\.io/i;
const GOT = /(?:thank(?:s| you)(?: so much| very much)? for (?:your )?(?:applying|application|submitting|interest in (?:the|our|joining|working))|(?:received|got) your (?:job )?application|application (?:was |has been |is )?(?:successfully )?(?:received|submitted|sent|complete)|you(?:'ve| have)? (?:successfully )?applied|successfully (?:applied|submitted))/i;
const ATS = /\b(?:workday|myworkday\w*|greenhouse|lever|icims|ashby\w*|smartrecruiters|taleo|jobvite|linkedin|indeed|handshake|usajobs|ziprecruiter|glassdoor|successfactors|workable|bamboohr|paylocity|adp|ultipro|ukg|rippling|gmail|google|outlook|notifications?|calendar)\b/i;

const W = "[A-Z0-9](?:[\\w&'’-]|\\.(?=\\w))*", NAME = `${W}(?:\\s+(?:(?:of|and|the|&)\\s+)?${W}){0,4}`;
const tidy = (s) => String(s || "").replace(/\s+(?:Careers?|Recruit\w*|Talent.*|Jobs|HR|Hiring.*|Team|University Recruiting)\b.*$/i, "").replace(/[\s.,:;!'’-]+$/, "").trim().slice(0, 60);
function company(from, subject, first) {
  for (const t of [subject, first]) for (const re of [new RegExp(`\\b(?:at|with|from)\\s+(${NAME})`), new RegExp(`\\b(?:sent to|appl(?:ying|ication|ied) (?:to|with)|interest in(?: joining| working (?:at|for|with))?)\\s+(${NAME})`)]) {
    const m = re.exec(t); if (m) { const c = tidy(m[1]); if (c.length > 1 && !ATS.test(c) && !/^(?:Your|You|We|Our|This|That|I|It|Dear|Hi|Hello|Thank|Please)\b/.test(c)) return c; }
  }
  /* two plain words are a person unless the address or the rest of the name says otherwise */
  const org = /\b(?:careers?|jobs?|hr|talent|recruit\w*|hiring|no-?reply|apply|applicant\w*)\b/i.test(from), n = tidy(String(from).replace(/<.*$/, "").replace(/["“”]/g, "").replace(/\s+(?:via|@|\||-|at)\s+.*$/i, "").replace(/\b(?:no[- ]?reply|do not reply)\b/gi, ""));
  return n && !n.includes("@") && !ATS.test(n) && (org || !/^[A-Z][a-z]+ [A-Z][a-z]+$/.test(n)) ? n : "";
}
function role(subject, first) {
  for (const t of [subject, first]) for (const re of [/\b(?:for|to|as|in) (?:the |our |an? )?(?:open )?(?:position of |role of |position: ?|role: ?)?((?:[A-Z(][^.!?\n]{2,78}?)) (?:position|role|opening|opportunity|job|requisition|vacancy)\b/, /\bappl(?:ying|ication|ied) (?:for|to) (?:the |our |an? )?([A-Z][^.!?\n]{2,70}?) (?:at|with) [A-Z]/, /\b(?:position|role|job title)(?: of|:) ?([A-Z][^.!?\n,]{3,70})/]) {
    const m = re.exec(t); if (m) { const r = m[1].replace(/\s*[([]?(?:req(?:uisition)?|job|id|r|#)[ .#:-]*(?:id)?[ #:-]*[A-Z]?\d{3,}[)\]]?.*$/i, "").replace(/^\d+\s*[-:]\s*/, "").replace(/[\s,:;-]+$/, "").trim(); if (r.length > 2 && !/\b(?:your|you|we)\b/i.test(r)) return r.slice(0, 90); }
  }
  return "";
}

/* ---------- when ---------- */
const MON = "jan feb mar apr may jun jul aug sep oct nov dec".split(" "), p2 = (n) => String(n).padStart(2, "0");
export function when(text, sent) {
  const full = new RegExp(`\\b(${MON.join("|")})[a-z]*\\.? (\\d{1,2})(?:st|nd|rd|th)?\\b(?:,? (20\\d\\d))?`, "gi"), short = /\b(\d{1,2})\/(\d{1,2})(?:\/(20\d\d|\d\d))?\b/g;
  for (const [re, f] of [[full, (m) => [MON.indexOf(m[1].toLowerCase()) + 1, +m[2], m[3]]], [short, (m) => [+m[1], +m[2], m[3]]]]) for (const m of text.matchAll(re)) {
    const [mo, d, y] = f(m), make = (yy) => `${yy}-${p2(mo)}-${p2(d)}`, year = y ? (y.length === 2 ? "20" + y : y) : sent.slice(0, 4);
    let on = make(year); if (!y && on < sent) on = make(+year + 1);
    if (!isDay(on) || on < sent || on > addDays(sent, 120)) continue;
    const t = /\b(\d{1,2})(?::(\d\d))? ?([ap])\.?m\b/i.exec(text.slice(m.index, m.index + 70)), h = t && +t[1] >= 1 && +t[1] <= 12 ? (+t[1] % 12) + (/p/i.test(t[3]) ? 12 : 0) : null;
    return { on, at: h == null ? "" : p2(h) + ":" + (t[2] || "00") };
  }
  const w = /within (?:the next )?(\w+)(?: \(\d+\))? (business |calendar )?(day|week|hour)s?/i.exec(text);
  if (w) { const n = +w[1] || { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, ten: 10 }[w[1].toLowerCase()]; if (n) return { on: addDays(sent, /week/i.test(w[3]) ? n * 7 : /hour/i.test(w[3]) ? Math.max(1, Math.floor(n / 24)) : n), at: "" }; }
  return null;
}
const clock = (t) => { const [h, m] = t.split(":").map(Number); return (h % 12 || 12) + (m ? ":" + p2(m) : "") + (h < 12 ? " am" : " pm"); };

/* ---------- one message ---------- */
export function read({ from = "", subject = "", text = "", on }) {
  subject = String(subject).replace(/\s+/g, " ").slice(0, 300);
  const plain = String(text).slice(0, 6000).replace(/https?:\/\/(\S{0,40})\S*/g, "$1").replace(/[ \t]+/g, " ");
  if (NOISE.test(subject)) return null;
  const said = plain.split(/(?<=[.!?])\s+|\n\s*\n|\n(?=[A-Z])/).map((s) => s.replace(/\s+/g, " ").trim()).filter((s) => s && !MAYBE.test(s)), body = said.join(" . "), all = subject + " . " + body;
  const got = GOT.test(all), hard = /(?:would|['’]d) like to (?:schedule|invite|speak|chat|talk|meet|set up|move you)|(?:please|to) (?:select|choose|pick|share|send|provide|let (?:me|us) know)[^.!?]{0,60}(?:time|availability)|invite you|calendly\.com|^\s*invitation:|interview (?:is )?(?:confirm|scheduled)|confirm\w*[^.!?]{0,40}interview/i.test(all) || said.some((s) => /^invitation:/i.test(s));
  const k = NO.test(body) || NO.test(subject) ? "no" : OFFER.test(all) ? "offer" : got && !hard && !(TEST.test(all) && /please (?:complete|take|finish)|invited (?:you )?to|link below|deadline/i.test(body)) ? "got" : TEST.test(all) ? "test" : TALK.test(all) || hard ? "talk" : null;
  if (!k) return null;
  const first = plain.replace(/\s+/g, " ").slice(0, 700), about = said.filter((s) => (k === "test" ? TEST.test(s) || /complete|deadline|due|expire/i.test(s) : /interview|call|meet|screen|speak|chat|scheduled|confirm|invitation|when:|date:|time:/i.test(s)));
  const t = k === "talk" || k === "test" ? when(subject + " . " + about.join(" . "), on) : null;
  return { k, co: company(from, subject, first), role: role(subject, first), real: k === "talk" && /\binterview\b/i.test(all) && !/phone screen|recruiter (?:call|screen)|intro\w* call/i.test(all), when: t, head: low(String(from).replace(/[<>@.]/g, " ") + " " + subject), body: plain };
}

/* ---------- whose it is ---------- */
const words = (s) => new Set(low(s).split(" ").filter((w) => w.length > 1 && !/^(?:of|and|for|to|in|at|ii|iii|full|time)$/.test(w)));
const alike = (a, b) => { const A = words(a), B = words(b); if (!A.size || !B.size) return false; const [s, l] = A.size <= B.size ? [A, B] : [B, A]; return [...s].filter((w) => l.has(w)).length / s.size >= 0.75; };
const has = (hay, name) => { const n = low(name); return n.length > 1 && (" " + hay + " ").includes(" " + n + " "); };
function whose(apps, m) {
  const live = apps.filter((a) => a?.company && !["Rejected", "Withdrawn"].includes(a.status)), co = low(m.co);
  let l = live.filter((a) => has(m.head, a.company) || (co && (low(a.company) === co || has(co, a.company) || (co.length > 3 && has(low(a.company), m.co)))));
  /* only named in the body: it has to be spelled the way a name is */
  if (!l.length) l = live.filter((a) => stageOf(a) > 0 && low(a.company).length > 3 && m.body.slice(0, 1500).includes(String(a.company).trim()));
  const sent = l.filter((a) => stageOf(a) > 0);
  return { l: sent.length ? sent : l, any: l.length > 0 };
}

const SAID = { got: "application received", no: "turned down", talk: "wants to talk", test: "sent an assessment", offer: "made an offer" };
const mailOf = (d) => { const m = obj(d, "mail"); list(m, "seen"); list(m, "log"); return m; };
/* do to one application what the message says */
function move(d, x, m, on, today) {
  const at = stageOf(x), go = (a) => career.app(d, { id: x.id, ...a }, on);
  if (m.k === "no") return go({ over: true });
  if (m.k === "offer") return go({ stage: 4 });
  if (m.k === "got") { if (at < 1) { go({ stage: 1 }); x.dateApplied = on; } if (m.role && (!x.role || /target|not listed/i.test(x.role))) x.role = m.role; return; }
  const to = m.k === "test" || !m.real ? 2 : 3;
  if (at < to) go({ stage: to });
  /* a day they named beats one you wrote down; "pick a time" only fills a gap, and only while it is news */
  if (m.when && m.when.on >= today) { go({ next: m.when.on, say: m.k === "test" ? "Assessment due" : (m.real ? "Interview" : "Call") + (m.when.at ? " at " + clock(m.when.at) : "") }); }
  else if (!m.when && !(isDay(x.nextDate) && x.nextDate >= today) && daysBetween(on, today) <= 3) go({ next: today, say: m.k === "test" ? "Take the assessment" : "Pick a time to talk" });
}

/* A batch of them. Returns how many did something. */
export function take(d, l, today) {
  const M = mailOf(d), seen = new Set(M.seen); let n = 0;
  const got = (Array.isArray(l) ? l : []).slice(0, 80).filter((x) => x && typeof x === "object" && /^[\w-]{4,64}$/.test(x.id || "") && !seen.has(x.id)).map((x) => ({ ...x, on: isDay(x.on) && x.on <= today ? x.on : today })).sort((a, b) => a.on.localeCompare(b.on));
  for (const x of got) {
    M.seen.push(x.id);
    const m = read(x); if (!m) continue;
    const apps = list(obj(d, "career"), "apps"), was = JSON.parse(JSON.stringify(apps)), w = whose(apps, m), fits = m.role ? w.l.filter((a) => alike(a.role, m.role)) : [];
    /* "we got it" about a title you don't have with them yet is a second application */
    const fresh = m.k === "got" && (!w.l.length || (m.role && !fits.length && w.l.every((a) => stageOf(a) > 0)));
    let one = fits.length === 1 ? fits[0] : w.l.length === 1 ? w.l[0] : null;
    const note = (more) => { M.log.push({ id: x.id, on: x.on, co: one?.company || m.co, k: m.k, ...more }); n++; };
    if (fresh || (!w.any && m.k !== "no" && m.k !== "offer")) {
      if (!m.co || (m.k !== "got" && !m.real && m.k !== "test")) continue;
      career.addApp(d, { co: m.co, role: m.role || "Role not listed", sent: true }, x.on); one = apps.at(-1);
      move(d, one, m, x.on, today);
    } else if (!w.any) continue;
    else if (!one && m.k === "got") continue;
    else if (!one || m.k === "offer") { note({ ask: true, role: m.role, to: (one ? [one] : fits.length ? fits : w.l).slice(0, 3).map((a) => a.id), ...(m.when ? { when: m.when } : {}), real: m.real }); continue; }
    /* an old "no" isn't about an application you sent after it */
    else if (isDay(one.dateApplied) && one.dateApplied > x.on && m.k !== "got") continue;
    else move(d, one, m, x.on, today);
    const ops = back({ career: { apps: was } }, { career: { apps } });
    if (ops.length) note({ app: one.id, ops });
  }
  M.seen = M.seen.slice(-800); M.log = M.log.slice(-60);
  return n;
}

export const mailActs = {
  mailBack(d, a) { const e = mailOf(d).log.find((x) => x.id === a.id && x.ops) || no("That's no longer listed.", 404); undo(d, e.ops); delete e.ops; e.undone = true; },
  mailAnswer(d, a, today) {
    const e = mailOf(d).log.find((x) => x.id === a.id && x.ask) || no("That's already answered.", 404);
    if (a.app) { const apps = list(obj(d, "career"), "apps"), x = apps.find((y) => y.id === a.app) || no("That application no longer exists.", 404), was = JSON.parse(JSON.stringify(apps)); move(d, x, e, e.on, today); e.app = x.id; e.ops = back({ career: { apps: was } }, { career: { apps } }); }
    delete e.ask;
  },
};
const brief = (s) => MON[+s.slice(5, 7) - 1].replace(/^./, (c) => c.toUpperCase()) + " " + +s.slice(8);
/* the last few, for the page, and what it wants to know */
export const mailView = (d) => ({ log: (d.mail?.log || []).filter((x) => !x.ask && (x.ops || x.undone)).slice(-12).reverse().map((x) => ({ id: x.id, on: x.on, co: x.co, say: SAID[x.k] || "", undone: !!x.undone })), on: !!d.mail?.key, last: d.mail?.last || null });
export function mailAsks(d) {
  const role = Object.fromEntries((d.career?.apps || []).map((a) => [a.id, a]));
  return (d.mail?.log || []).filter((x) => x.ask).map((x) => {
    const to = (x.to || []).map((i) => role[i]).filter((a) => a && !["Rejected", "Withdrawn"].includes(a.status)); if (!to.length) return null;
    const pick = to.length > 1;
    return { id: "mail:" + x.id, q: pick ? `Which ${x.co || to[0].company} job is this about?` : `Did ${to[0].company} make you an offer?`, why: `An email from ${brief(x.on)} says: ${SAID[x.k]}${x.role ? `, ${x.role}` : ""}.`,
      o: [...to.map((a) => ({ t: pick ? a.role || "The one with no title" : "Yes", do: { type: "mailAnswer", id: x.id, app: a.id } })), { t: pick ? "Neither" : "No", quiet: true, do: { type: "mailAnswer", id: x.id } }] };
  }).filter(Boolean);
}
