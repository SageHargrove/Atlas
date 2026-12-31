/* "Can I get it?", answered from the same line the river is drawn from: what is
   in the account, the bills and paydays ahead, and what you usually spend.
   Pure: the month, the savings and a price in; one of five answers out. */
export function afford({ month: m, saving: s }, price) {
  const next = m.next, worst = next.reduce((a, d) => (d.v < a.v ? d : a), next[0]);
  /* yours to spend, bills and savings already taken out */
  if (price <= m.safe) return { k: "yes", left: m.safe - price, low: worst.v - price, on: worst.on };
  /* it never runs dry, but some of it was meant for something else */
  if (worst.v >= price) return { k: "tight", over: price - m.safe, low: worst.v - price, on: worst.on };
  /* the first day after which it stays above water */
  let i = next.length;
  for (let low = Infinity; i > 0 && (low = Math.min(low, next[i - 1].v)) >= price; ) i--;
  if (i > 0 && i < next.length) return { k: "wait", on: next[i].on, paid: next[i].inn.length > 0, spare: Math.min(...next.slice(i).map((d) => d.v)) - price };
  /* further away than the line goes, so it is up to what a usual month leaves over */
  const short = price - Math.max(0, m.safe), months = s.kept > 0 ? short / s.kept : Infinity;
  return { k: months <= 60 ? "save" : "no", short, months, stash: s.stash };
}

/* A thing and what it costs, in whichever order they were typed. */
export function priced(text) {
  const t = String(text || "").trim(), m = t.match(/\$\s?(\d[\d,]*(?:\.\d{1,2})?)(k?)(?![\w.])/i) || [...t.matchAll(/(?:^|\s)(\d[\d,]*(?:\.\d{1,2})?)(k?)(?=\s|$)/gi)].pop();
  if (!m) return { n: t, v: 0 };
  const v = Number(m[1].replace(/,/g, "")) * (m[2] ? 1000 : 1);
  return { n: (t.slice(0, m.index) + " " + t.slice(m.index + m[0].length)).replace(/\s+/g, " ").replace(/^[\s,:-]+|[\s,:-]+$/g, "").replace(/\s+(?:for|at|is|costs?)$/i, ""), v };
}
