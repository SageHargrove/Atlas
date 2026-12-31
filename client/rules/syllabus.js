/* A syllabus, read for what goes on a calendar: when the class meets, the exams,
   what is due and when, and the last day to drop. Everyone writes these their own
   way, so nothing here is kept without being shown first, and wherever it had to
   guess it says so. Pure: words and a day in, a list out. */
const MON = "jan feb mar apr may jun jul aug sep oct nov dec".split(" "), DAY = 86400000, p2 = (n) => String(n).padStart(2, "0");
const iso = (y, m, d) => { const t = Date.UTC(y, m - 1, d), x = new Date(t); return x.getUTCMonth() === m - 1 ? x.toISOString().slice(0, 10) : ""; };
const dow = (s) => new Date(s).getUTCDay(), plus = (s, n) => new Date(Date.parse(s) + n * DAY).toISOString().slice(0, 10);
const NAME = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/* R is Thursday, because T was taken */
const LETTER = { su: 0, sun: 0, sunday: 0, u: 0, m: 1, mo: 1, mon: 1, monday: 1, t: 2, tu: 2, tue: 2, tues: 2, tuesday: 2, w: 3, we: 3, wed: 3, wednesday: 3, r: 4, th: 4, thu: 4, thur: 4, thurs: 4, thursday: 4, f: 5, fr: 5, fri: 5, friday: 5, s: 6, sa: 6, sat: 6, saturday: 6 };
const M = `(${MON.join("|")})[a-z]*\\.? ?`, WD = "(?:\\b(Mon|Tues?|Wed|Thur?s?|Fri|Sat|Sun|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|MW|[MTWRF])[.,]? +)?";
const DATE = new RegExp(`${WD}\\b(?:${M}(\\d{1,2})(?:st|nd|rd|th)?(?: ?[-–] ?(?:${M})?(\\d{1,2})(?:st|nd|rd|th)?\\b)?(?:,? (20\\d\\d))?|(\\d{1,2})\\/(\\d{1,2})(?:\\/(20\\d\\d|\\d\\d))?(?: ?[-–] ?(\\d{1,2})\\/(\\d{1,2}))?)(?![\\d/%])`, "gi");

const EXAM = /\b(?:mid[- ]?term|exams?|tests?|finals?(?! (?:papers?|projects?|essays?|drafts?|presentations?|portfolio|reports?)))\b/i, WORK = /\b(?:due|homework|hw|assignments?|(?:\w-)?quiz(?:zes)?|papers?|essays?|projects?|lab reports?|presentations?|activit(?:y|ies)|discussion (?:post|board)|problem set|pset|portfolio|drafts?|proposal|submit)\b/i;
const OFF = /\b(?:no class(?:es)?|holidays?|break|recess|xmas|christmas|thanksgiving|mlk|martin luther king|presidents.? day|labor day|memorial day|veterans day|columbus day|good friday|easter|passover|eid|diwali|juneteenth|independence day|mardi gras|class(?:es)? cancel?led|university closed)\b/i, NOTYOU = /\bgrades?\b[^.]{0,50}\b(?:due|posted)\b|office hours/i;

/* which year "Jan. 7" is in: the one closest to the middle of the term it names */
function anchor(text, today) {
  const m = /\b(winter|spring|summer|fall|autumn)\b[^\n\d]{0,20}(20\d\d)(?: ?[-–/] ?(\d{2,4}))?/i.exec(text); if (!m) return today;
  const y = m[3] ? +(m[3].length === 2 ? m[2].slice(0, 2) + m[3] : m[3]) : +m[2], s = m[1].toLowerCase();
  return s === "winter" ? `${y}-01-15` : s === "spring" ? `${y}-03-20` : s === "summer" ? `${y}-07-01` : `${m[2]}-10-15`;
}
const near = (m, d, y, mid) => (y ? iso(+(String(y).length === 2 ? "20" + y : y), m, d) : [-1, 0, 1].map((k) => iso(+mid.slice(0, 4) + k, m, d)).filter(Boolean).sort((a, b) => Math.abs(Date.parse(a) - Date.parse(mid)) - Math.abs(Date.parse(b) - Date.parse(mid)))[0] || "");
function found(s, mid) {
  return [...s.matchAll(DATE)].map((m) => {
    const mo = m[2] ? MON.indexOf(m[2].toLowerCase()) + 1 : +m[7], d = m[2] ? +m[3] : +m[8]; if (mo < 1 || mo > 12) return null;
    const on = near(mo, d, m[2] ? m[6] : m[9], mid); if (!on) return null;
    const mo2 = m[2] ? (m[4] ? MON.indexOf(m[4].toLowerCase()) + 1 : mo) : +m[10], d2 = m[2] ? +m[5] : +m[11], to = d2 ? near(mo2, d2, "", on) : "";
    return { on, to: to > on ? to : "", said: m[1] ? LETTER[m[1].toLowerCase()] : undefined, i: m.index, end: m.index + m[0].length };
  }).filter(Boolean);
}

function meets(lines) {
  const T = "(\\d{1,2})(?::(\\d\\d))? ?([ap])?\\.?m?\\.?", re = new RegExp(`\\b((?:Mon|Tues?|Wed|Thur?s?|Fri|Sat|Sun)[a-z]*(?:(?:,? and |, ?|\\/| & | )(?:Mon|Tues?|Wed|Thur?s?|Fri|Sat|Sun)[a-z]*)*|(?:M|Tu|Th|T|W|R|F)+)\\b[ ,:@]*(?:from |at )?${T} ?(?:-|–|to) ?${T}`);
  for (const l of lines) {
    if (/office|tutor|help desk|\bTA\b/i.test(l.split(re)[0] || "")) continue;
    const m = re.exec(l); if (!m) continue;
    const days = [...new Set((/^(?:M|Tu|Th|T|W|R|F)+$/.test(m[1]) ? m[1].match(/Tu|Th|[MTWRF]/g) : m[1].match(/Mon|Tue|Wed|Thu|Fri|Sat|Sun/gi)).map((x) => LETTER[x.toLowerCase()]))].sort();
    /* "2 - 3:50 pm" is an afternoon at both ends; "11 - 12:15 pm" isn't */
    const half = (h, x) => (h % 12) + (x === "p" ? 12 : 0); let b = half(+m[5], m[7]?.toLowerCase()), a = half(+m[2], (m[4] || m[7])?.toLowerCase());
    if (!m[4] && m[7] && a > b) a -= 12;
    if (!m[4] && !m[7]) { if (a < 7) a += 12; if (b < a) b += 12; }
    if (+m[2] > 12 || +m[5] > 12 || a < 0) continue;
    const where = l.slice(m.index + m[0].length).split("\t")[0].replace(/^[\s,;:()-]+/, "").replace(/[\s,;)]+$/, "").slice(0, 40);
    return { days, at: p2(a) + ":" + (m[3] || "00"), end: p2(b) + ":" + (m[6] || "00"), where: /^[A-Z]/.test(where) && /\d/.test(where) ? where : "" };
  }
  return null;
}

/* what is left of a line once the date is out of it */
const name = (s) => s.replace(/\s*;\s*/g, ", ").replace(/\b(?:last|first) day of class(?:es)?\b/gi, "").replace(/^(?:week|module|unit|day)\s*#?\d+\b[:.,-]*/i, "").replace(/\((?:tentative|tba)\)/gi, "").replace(/\s+/g, " ").replace(/^[\s,;:.–-]+|[\s,;:–-]+$/g, "").replace(/\s+(?:is|are|will be)?\s*(?:on|by|at|,)$/i, "").trim().slice(0, 110);
const day = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");

export function readSyllabus(text, today) {
  const src = String(text || "").replace(/\r/g, "").replace(/[\u00a0\u2007\u202f]/g, " ").slice(0, 200000), lines = src.split("\n").map((l) => l.replace(/^ +| +$/g, "")).filter((l) => l.trim()), mid = anchor(src.slice(0, 4000), today);
  const c = /\b([A-Z][A-Za-z]{2,14}|[A-Z]{2,5})[ -]?(\d{3,4}[A-Z]?)\b/.exec(lines.slice(0, 15).filter((l) => !/phone|office|room|prereq/i.test(l)).join("\n")), meet = meets(lines), out = [], held = [];
  const add = (t, x, kind, more = {}) => {
    t = name(t); if (t.length < 2) return;
    const wrong = x.said !== undefined && dow(x.on) !== x.said ? `It says ${NAME[x.said]}, but that date is a ${NAME[dow(x.on)]}` : "";
    const same = out.find((o) => o.on === x.on && (day(o.t).includes(day(t)) || day(t).includes(day(o.t)))); if (same) return;
    out.push({ t: t[0].toUpperCase() + t.slice(1), on: x.on, kind, ...(x.to && kind === "off" ? { to: x.to } : {}), ...more, ...(wrong ? { note: wrong } : {}) });
  };
  let heads = [], weeks = false;
  for (const l of lines) {
    const cells = l.split("\t").map((x) => x.trim()), D = found(cells[0], mid), lead = D.find((d) => d.i < 14) && (D[0].i < 3 || /^\W*(?:week|module|unit|day)\b/i.test(cells[0])) ? D[0] : null;
    if (cells.length > 1 && !lead && cells.filter((x) => /^(?:date|week|day|topics?|reading|chapter|assign|due|homework|event|by |module|exam)/i.test(x)).length > 1) { heads = cells; continue; }
    if (!lead) {
      /* a sentence with a day in it only counts if it is about something that ends that day */
      if (l.length < 160) for (const x of found(l, mid)) { const before = l.slice(0, x.i), after = l.slice(x.end); if (EXAM.test(l) && !NOTYOU.test(l) && l.length < 90) add((before + " " + after).replace(/\s*\b(?:on|is|by)\b[\s.]*$/i, ""), x, "exam"); else if (/\bdue\b/i.test(l) && !NOTYOU.test(l) && l.length < 90) add(before.replace(/\b(?:is |are )?due\b.*$/i, "") || after, x, "due"); }
      continue;
    }
    held.push(lead.on); if (lead.to) { held.push(lead.to); weeks = true; }
    const rest = [cells[0].slice(lead.end), ...cells.slice(1)], week = !!lead.to, one = cells.length === 1;
    rest.forEach((cell, i) => {
      for (const bit of cell.split(/\s;\s/)) {
        const inner = found(bit, mid)[0], h = heads[i] || "";
        if (!bit.trim() || NOTYOU.test(bit)) continue;
        const x = inner || (week ? { on: lead.to } : lead), t = inner ? bit.slice(0, inner.i) + " " + bit.slice(inner.end) : bit, more = week && !inner ? { week: true } : {};
        if (OFF.test(t)) add(t, inner || lead, "off");
        else if (EXAM.test(t) && !/^(?:review|prep)/i.test(t.trim())) { const m = one || !/due|exam|assign|event/i.test(h) ? /\b(?:(?:mid[- ]?term|final|unit)\s*)?(?:exams?|tests?|mid[- ]?term|final)\b(?:\s*(?:#?\d+|[IVX]+)\b)?/i.exec(t) : null; add(m ? m[0] : t, x, "exam", more); }
        else if ((WORK.test(t) && (!/reading|topic/i.test(h) || /\bdue\b|(?:hw|homework|quiz|assignment|essay|project|report|paper|activity) ?#?\d/i.test(t))) || (/due|assignment|homework|submit/i.test(h) && !/reading|topic/i.test(h) && cells.length > 1)) { const k = one && week ? t.search(WORK) : 0; add(k > 0 ? t.slice(k) : t, x, "due", more); }
      }
    });
  }
  const flat = src.replace(/\s+/g, " "), w = /\b(?:latest|last|final) (?:date|day)[^.]{0,40}\b(?:drop|withdraw|resign)[^.]{0,140}/i.exec(flat), wd = w && found(flat.slice(w.index, w.index + w[0].length + 30), mid)[0];
  if (wd) add("Last day to drop", wd, "due");

  /* the class itself: from the first day to the last, without the days the schedule leaves out */
  const on = [...new Set(held)].sort(); let klass = null;
  if (meet) {
    const mine = on.filter((d) => meet.days.includes(dow(d))), from = (weeks ? on[0] : mine[0] || on[0]) || today, until = (weeks ? on.at(-1) : mine.at(-1) || on.at(-1)) || plus(mid, 60), all = [];
    for (let d = from; d <= until; d = plus(d, 1)) if (meet.days.includes(dow(d))) all.push(d);
    const listed = !weeks && mine.length > 4 && mine.length >= all.length * 0.55, offs = out.filter((o) => o.kind === "off");
    klass = { ...meet, from, until, skip: all.filter((d) => (listed && !mine.includes(d)) || offs.some((o) => d >= o.on && d <= (o.to || o.on))) };
    /* an exam on a class day is at class time */
    for (const o of out) if (o.kind === "exam" && !o.week && meet.days.includes(dow(o.on)) && !o.at) o.at = meet.at;
  }
  const items = out.sort((a, b) => a.on.localeCompare(b.on));
  return { course: c ? `${c[1]} ${c[2]}` : "", meets: klass && klass.until >= today ? klass : null, items: items.filter((o) => (o.to || o.on) >= today), gone: items.filter((o) => (o.to || o.on) < today).length };
}
