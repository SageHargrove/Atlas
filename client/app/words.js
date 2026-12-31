/* Reading a day and a time out of plain words, for the box that takes anything:
   "dentist friday 9:30" is a plan on Friday, "gym $25 on the 12th" is a bill.
   Only the usual ways of saying it, and what is understood is always shown
   before it is kept. Pure: words and a day in, a small object out. */
const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const p2 = (n) => String(n).padStart(2, "0");
const iso = (d) => d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate());
const day = (s, n = 0) => { const d = new Date(s + "T12:00:00"); d.setDate(d.getDate() + n); return iso(d); };
const real = (y, m, d) => { const x = new Date(y, m - 1, d, 12); return x.getMonth() === m - 1 && x.getDate() === d ? iso(x) : ""; };

const DOW = DAYS.map((d) => d.slice(0, 3) + "(?:" + d.slice(3) + "|" + (d[0] === "t" ? d.slice(3, 4) + "(?:rs?)?" : "") + ")?s?").join("|");
export function read(text, today) {
  let t = " " + String(text || "").replace(/\s+/g, " ").trim() + " ", on = "", at = "", v = 0, rep = null;
  const take = (re, f) => { const m = t.match(re); if (!m) return false; const r = f(m); if (r === false) return false; t = t.replace(m[0], " "); return true; };
  /* a date with no year is the next one that hasn't gone by */
  const next = (m, d) => { const y = +today.slice(0, 4), a = real(y, m, d); return a && a < today ? real(y + 1, m, d) : a; };

  take(/ \$\s?(\d[\d,]*(?:\.\d{1,2})?)(?= )/, (m) => void (v = +m[1].replace(/,/g, "")));
  /* "class mon wed fri 10am until may 7": which days, how often, and when it stops */
  if (!v) {
    let until = "";
    take(new RegExp(" (?:until|till|through|thru) (?:(\\d{4}-\\d\\d-\\d\\d)|(\\d{1,2})\\/(\\d{1,2})|(" + MONTHS.join("|") + ")[a-z]*\\.? (\\d{1,2})(?:st|nd|rd|th)?)(?= )", "i"), (m) => { until = m[1] || (m[2] ? next(+m[2], +m[3]) : next(MONTHS.indexOf(m[4].toLowerCase()) + 1, +m[5])); return until ? undefined : false; });
    const week = (l, n = 1) => { const days = [...new Set(l)].sort(), now = new Date(today + "T12:00:00").getDay(); rep = { unit: "week", n, days }; on = day(today, Math.min(...days.map((d) => (d - now + 7) % 7))); };
    const named = (s) => [...s.matchAll(new RegExp("\\b(?:" + DOW + ")\\b", "gi"))].map((m) => DAYS.findIndex((d) => d.startsWith(m[0].toLowerCase().slice(0, 3))));
    take(/ (?:every |each )(?:week)?days?(?= )| daily(?= )/i, (m) => week(/weekday/i.test(m[0]) ? [1, 2, 3, 4, 5] : [0, 1, 2, 3, 4, 5, 6]))
      || take(new RegExp(" (?:on )?(?:every |each )(other )?((?:(?:" + DOW + ")(?:,? and |, ?|\\/| & | )?)+)(?= )", "i"), (m) => week(named(m[2]), m[1] ? 2 : 1))
      || take(new RegExp(" (?:on )?((?:(?:" + DOW + ")(?:,? and |, ?|\\/| & | )){1,6}(?:" + DOW + "))(?= )", "i"), (m) => week(named(m[1])))
      || take(/ (?:every (other )?(week|month|year)|(week|month|year)ly)(?= )/i, (m) => { rep = { unit: (m[2] || m[3]).toLowerCase(), n: m[1] ? 2 : 1, days: [] }; });
    if (rep && until) rep.until = until;
    else if (until) t = t.trimEnd() + " until " + until + " ";
    t = " " + t.replace(/\s+/g, " ").trim() + " ";
  }
  take(/ (?:at |@ ?)?(\d{1,2})(?::(\d\d))? ?(am|pm|a|p)(?= )/i, (m) => {
    const h = +m[1]; if (h < 1 || h > 12 || +(m[2] || 0) > 59) return false;
    at = p2((h % 12) + (/^p/i.test(m[3]) ? 12 : 0)) + ":" + (m[2] || "00");
  }) || take(/ (?:at |@ ?)?([01]?\d|2[0-3]):([0-5]\d)(?= )/i, (m) => {
    /* 9:30 is the morning, 2:30 is not */
    const h = +m[1]; at = p2(h > 0 && h < 7 && m[1].length === 1 ? h + 12 : h) + ":" + m[2];
  }) || take(/ (?:at )?noon(?= )/i, () => void (at = "12:00"));

  take(/ (?:on )?(\d{4}-\d\d-\d\d)(?= )/, (m) => void (on = m[1]))
    || take(/ (?:on )?(\d{1,2})\/(\d{1,2})(?= )/, (m) => (on = next(+m[1], +m[2])) !== "" && undefined)
    || take(new RegExp(" (?:on )?(" + MONTHS.join("|") + ")[a-z]*\\.? (\\d{1,2})(?:st|nd|rd|th)?(?= )", "i"), (m) => ((on = next(MONTHS.indexOf(m[1].toLowerCase()) + 1, +m[2])) ? undefined : false))
    || take(/ (day after tomorrow|today|tonight|tomorrow|tmrw)(?= )/i, (m) => { on = day(today, /after/i.test(m[1]) ? 2 : /^to(day|night)/i.test(m[1]) ? 0 : 1); })
    || take(/ in (\d{1,3}) (day|week|month)s?(?= )/i, (m) => { on = day(today, +m[1] * (/^d/i.test(m[2]) ? 1 : /^w/i.test(m[2]) ? 7 : 30)); })
    || take(/ next week(?= )/i, () => { on = day(today, 7); })
    || take(new RegExp(" (?:on )?(next |this )?(" + DAYS.map((d) => d.slice(0, 3) + "(?:" + d.slice(3) + "|" + (d[0] === "t" ? d.slice(3, 4) + "s?" : "") + ")?").join("|") + ")(?= )", "i"), (m) => {
      const w = DAYS.findIndex((d) => d.startsWith(m[2].toLowerCase().slice(0, 3))), now = new Date(today + "T12:00:00").getDay(); let n = (w - now + 7) % 7;
      if (/next/i.test(m[1] || "")) n += n < 1 ? 7 : 0; else if (n === 0) n = 7;
      on = day(today, n);
    });
  let dom = 0;
  if (v) take(/ (?:every month )?(?:on )?the (\d{1,2})(?:st|nd|rd|th)?(?: of (?:the|every) month)?(?= )/i, (m) => (+m[1] >= 1 && +m[1] <= 31 ? void (dom = +m[1]) : false));
  else if (!on) take(/ (?:on )?the (\d{1,2})(?:st|nd|rd|th)(?= )/i, (m) => {
    const d = new Date(today + "T12:00:00"), k = +m[1];
    for (let i = 0; i < 3; i++) { const x = new Date(d.getFullYear(), d.getMonth() + i, 1), r = real(x.getFullYear(), x.getMonth() + 1, k); if (r && r >= today) return void (on = r); }
    return false;
  });
  t = t.replace(/\s+/g, " ").trim().replace(/\s+(?:on|at|by|for|the)$/i, "").replace(/^[,.\s]+|[,.\s]+$/g, "");
  /* a time alone means the next time the clock says it */
  if ((at || rep) && !on) on = today;
  return { t: t ? t[0].toUpperCase() + t.slice(1) : "", on, at, v, dom, ...(rep ? { rep } : {}) };
}
