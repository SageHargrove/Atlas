/* What a bank line means: is it spending, income, or your own money moving, and
   what was it for. Pure, so it can be tested and used for a bank connection and
   an imported file alike. */
import crypto from "crypto";

export const DEBT = ["Credit card", "Auto loan", "Student loan", "Mortgage", "Personal loan", "Other debt"];

/* ---------------- transfer detection ----------------
   A credit-card payment appears TWICE in a sync: an outflow from checking AND an
   inflow on the card. Counting the outflow as spending double-counts the purchases
   (which were already imported as spending), and counting the card credit as income
   fabricates income. Same story for checking→savings moves. These are classified
   as kind "xfer" — kept in the ledger, excluded from income/spending math. */
const XFER_RE = /\btransfer\b|\bxfer\b|autopay|auto ?pay|card ?(?:pay(?:ment)?|pmt)\b|payment to .{0,28}(?:card|loan|mortgage)|crd (?:pmt|pay)|\bpymt\b|\bpmt\b|payment thank ?you|automatic payment.{0,6}thank|thank you.*payment|internet payment|jpmorgan chase bank|\be-?payment\b|\bepay\b|directpay|fid(?:elity)? bkg|\bmoneyline\b|\bwebull\w*|\brobinhood\w*|\bschwab\w*|\bvanguard\b|e\*trade|\bacorns\b|\bbetterment\b|\bwealthfront\w*|\bcoinbase\w*|m1 ?finance|\btd ameritrade|interactive brokers/i;

/* Split one incoming transaction according to the user's standing rules.
   Returns null when nothing matches, so the caller can keep the original row.

   The tellerId stays on exactly ONE part. Copying it to both would make the
   next sync think it had already imported the other half; dropping it entirely
   would make the next sync re-import the whole payment as a duplicate. */
export function splitByRules(row, rules) {
  if (!Array.isArray(rules) || !rules.length || row.kind !== "out") return null;
  const note = String(row.note || "").toLowerCase();
  const amt = Math.round((Number(row.amount) || 0) * 100) / 100;
  for (const r of rules) {
    const m = String(r.match || "").trim().toLowerCase();
    if (!m || !note.includes(m)) continue;
    if (r.minAmount && amt < Number(r.minAmount)) continue;
    const parts = (r.parts || []).filter((p) => p.catId && Number(p.amount) > 0);
    if (!parts.length) continue;
    const fixed = parts.reduce((s, p) => s + Number(p.amount), 0);
    /* The remainder is whatever the fixed parts don't claim, so rent absorbs a
       rise in the total rather than the split silently failing to add up. */
    const rest = Math.round((amt - fixed) * 100) / 100;
    if (rest < 0) continue;                       // rule bigger than the payment — leave it alone
    const out = parts.map((p, i) => ({
      id: crypto.randomUUID(), accountId: row.accountId, date: row.date, kind: "out",
      amount: Math.round(Number(p.amount) * 100) / 100, catId: p.catId,
      note: row.note + (p.label ? " (" + p.label + ")" : ""), splitOf: row.tellerId || row.id, kindSet: true,
      ...(i === 0 ? { tellerId: row.tellerId } : {}),
    }));
    if (rest > 0 && r.remainderCatId) {
      out.push({ id: crypto.randomUUID(), accountId: row.accountId, date: row.date, kind: "out",
        amount: rest, catId: r.remainderCatId, note: row.note, splitOf: row.tellerId || row.id, kindSet: true });
    } else if (rest > 0) {
      out[0].amount = Math.round((out[0].amount + rest) * 100) / 100;   // no remainder category — fold it in
    }
    return out;
  }
  return null;
}

/* Classify a synced transaction. Inflows on debt accounts (a card or loan payment
   arriving, or a refund) are never income. */
export function classifyKind(amt, accType, note) {
  if (XFER_RE.test(String(note || ""))) return "xfer";
  if (amt > 0 && DEBT.includes(accType)) return "xfer";
  return amt > 0 ? "in" : "out";
}

/* Same amount, opposite direction, different accounts, within 4 days → the two
   sides of one transfer that keyword matching missed. Only synced, uncategorized
   rows without a manual kind override (kindSet) are touched. */
export function markTransferPairs(txns) {
  const cand = txns.filter((t) => t.tellerId && !t.catId && !t.kindSet && (t.kind === "in" || t.kind === "out"));
  const ins = cand.filter((t) => t.kind === "in");
  const used = new Set();
  let n = 0;
  for (const o of cand) {
    if (o.kind !== "out") continue;
    const m = ins.find((i) => !used.has(i.id) && i.accountId !== o.accountId &&
      Math.abs(Number(i.amount) - Number(o.amount)) < 0.005 &&
      Math.abs(new Date(i.date) - new Date(o.date)) <= 4 * 864e5);
    if (m) { o.kind = "xfer"; m.kind = "xfer"; o.dir = -1; m.dir = 1; used.add(m.id); n += 2; }
  }
  return n;
}

/* ---------------- auto-categorization ----------------
   Deterministic first pass so synced transactions don't all land uncategorized:
   1) merchant memory — how the user categorized this merchant before always wins;
   2) keyword rules for common US merchants, mapped onto the user's category NAMES
      (case-insensitive; a rule whose category the user deleted is skipped).
   */
export const normMerchant = (note) =>
  String(note || "").toLowerCase().replace(/\(recurring\)/g, "").replace(/[#*\d]+/g, " ").replace(/[^a-z& ]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 28);
const CAT_RULES = [
  /* Rules run in order and the first match wins, so the specific ones that a
     broader rule would swallow go first. */
  [/\bexxon\b|\bmobil\b|conoco|phillips ?66|\bshell oil|\bchevron\b|\bcitgo\b|\bvalero\b|\bsunoco\b|\bmarathon\b|\bcircle k|\bracetrac\b|\bquiktrip\b|\bqt \d|\bbuc-?ee|\bmurphy usa|\bpilot travel|\bloves? travel|\bwawa\b|\bsheetz\b|\bkwik|\bcasey'?s gen/, "Transport"],
  [/\bsalon\b|\bbarber|haircut|\bsupercuts\b|great clips|sport ?clips|hair ?(salon|studio|co\b)|\bspa\b|\bnails?\b|massage/, "Health"],
  [/simplefin|link\.com\*|\blink com simplefin/, "Subscriptions"],
  [/\birs\b|internal revenue|us ?treasury|treas ?tax|tax ?(pmt|payment)|dept? of revenue|state tax|franchise tax|turbotax|h&r block|jackson hewitt|taxact/, "Taxes"],
  /* A car payment is not Transport (that's fuel and parking) and not Rent: a
     budget line is something you can cut, and you can't cut a loan payment. */
  [/\b(auto|car) (loan|pmt|payment|finance)|carmax auto|capital one auto|ally (auto|financial)|santander consumer|chrysler capital|toyota financial|honda financial|ford credit|gm financial|nissan motor accept|hyundai motor finance|westlake financial|exeter finance|bridgecrest|\bcredit acceptance\b|drivetime|regional acceptance/, "Car / loan payment"],
  [/\b(student ?loan|nelnet|mohela|navient|great lakes|aidvantage|sallie mae|earnest|sofi loan)\b/, "Car / loan payment"],
  /* Walmart calls itself "WM SUPERCENTER" on a statement */
  [/kroger|trader joe|aldi|wal-?mart|\bwm supercenter|\bwm superc|neighborhood market|h-?e-?b\b|publix|safeway|whole ?foods|wholefds|costco|sam'?s club|food lion|winn-?dixie|meijer|sprouts|wegmans|grocery|supermarket/, "Groceries"],
  /* No list holds every restaurant, so the generic words do most of the work.
     "Tst*" is what Toast puts in front of an independent restaurant's name. */
  [/mcdonald|five guys|chipotle|taco bell|burger|wendy|chick.?fil|kfc|popeyes|starbucks|dunkin|subway\b|domino|pizza|panera|sonic drive|whataburger|panda express|raising cane|grill|restaur|cafe|café|coffee|doordash|uber ?eats|grubhub|postmates|seamless|caviar|bakery|diner|ihop|waffle house|bon appetit|culver|zaxby|wingstop|jimmy john|jersey mike|\btst\*|\btoast\b ?\*|\bsq \*|donut|doughnut|chicken|\bbbq\b|bb\.?q|barbecue|taco|sushi|ramen|noodle|deli\b|bistro|brewing|brewery|taproom|pub\b|tavern|bar & grill|steakhouse|buffet|creamery|ice cream|frozen yogurt|smoothie|juice bar|boba|tea house|sandwich|burrito|wings\b|kitchen\b|eatery|food ?truck|catering|snack|bagel|pretzel|cupcake|\bpho\b|\bwok\b|hibachi|teriyaki|cantina|taqueria|trattoria|pizzeria/, "Eating out"],
  [/exxon|shell oil|chevron|texaco|citgo|valero|racetrac|quiktrip|\bqt\b|speedway|murphy usa|circle k|7-?eleven fuel|uber(?! ?eats)|lyft|parking|toll|jiffy lube|autozone|o'?reilly|discount tire|car wash/, "Transport"],
  /* Utilities before Subscriptions: internet is a utility, not something to cut
     like a streaming service. */
  [/spectrum|xfinity|comcast|optimum|cox communi|at&?t\b|verizon|t-?mobile|sparklight|centurylink|frontier comm|google fiber|starlink|duke energy|dominion energy|con ?ed|pg&?e|national grid|city of \w+ util|water (works|dept|utility)|sewer|waste management|republic services|trash|electric (co|company|coop|service)|power (and|&) light|gas (co|company|utility)|utility|utilities/, "Utilities"],
  /* Other companies share these names, so the airline has to say so or show the ticket
     number it always adds. */
  [/southwest airlines|southwes\w* \d|delta air|american air|united air|jetblue|alaska air|spirit air|frontier air|allegiant|hawaiian air|expedia|kayak|priceline|orbitz|booking\.com|airbnb|vrbo|hertz|enterprise rent|avis|budget rent|national car|amtrak|greyhound|\bairlines?\b|\bairways\b/, "Transport"],
  [/netflix|spotify|hulu|disney ?\+|hbo ?max|paramount|peacock|crunchyroll|youtube ?(premium|tv)|apple\.com\/bill|apple ?one|icloud|google ?(one|storage)|dropbox|adobe|microsoft 365|xbox game|playstation|nintendo|patreon|twitch|discord|cloudflare|github|godaddy|namecheap|\bvpn\b|audible|kindle unltd|anthropic|openai|chatgpt|claude/, "Subscriptions"],
  [/amazon|amzn|target\b|best buy|ebay|etsy|dollar (general|tree)|five below|ross store|tj ?maxx|marshalls|old navy|h&m\b|zara|nike|shein|temu|home depot|lowe'?s|ikea|j\.? ?crew|gap\b|banana republic|american eagle|hollister|abercrombie|urban outfitters|forever 21|uniqlo|lululemon|dick'?s sporting|academy sports|belk\b|dillard|macy'?s|nordstrom|kohl'?s|jcpenney|sephora|ulta|bath ?& ?body/, "Shopping"],
  [/rent\b|apartment|property (mgmt|management)|landlord/, "Rent"],
  [/\bgym\b|planet fitness|la fitness|ymca|crunch fitness|health club|fitness|athletic club|wellness|orangetheory|f45|crossfit|pilates|yoga|peloton|walgreens|cvs\b|rite aid|pharmacy|drug ?store|clinic|dental|dentist|orthodon|doctor|\bmd\b ?office|physician|hospital|urgent care|optical|optometr|vision center|therapy|therapist|chiroprac|dermatolog|lab ?corp|quest diagnostic|medical|health ?care|\brx\b/, "Health"],
  [/cinema|cinemark|\bamc\b|regal|steam(games| purchase)|steampowered|epic games|riot|blizzard|ticketmaster|stubhub|bowling|arcade|spotify concert|eventbrite/, "Fun"],
];
/* payments between people share one merchant key but mean something
   different every time — never let one categorization spread to all of them */
const P2P_RE = /venmo (payment|cashout)|cash ?app|zelle/i;
export function buildMerchantMemory(txns, cats) {
  const catIds = new Set((cats || []).map((c) => c.id));
  const mem = {};
  for (const t of txns) { // insertion order: later (newer) categorizations overwrite older ones
    if (t.kind === "out" && t.catId && catIds.has(t.catId) && t.note && !P2P_RE.test(t.note)) {
      const k = normMerchant(t.note);
      if (k.length >= 3) mem[k] = t.catId;
    }
  }
  return mem;
}
export function autoCategorize(note, cats, memory) {
  const key = normMerchant(note);
  if (key && memory[key]) return memory[key];
  const n = String(note || "").toLowerCase();
  for (const [re, name] of CAT_RULES) {
    if (re.test(n)) {
      const c = (cats || []).find((x) => x.name.toLowerCase() === name.toLowerCase());
      if (c) return c.id;
    }
  }
  return "";
}


/* A connection doesn't say what kind of account it is, so guess from the name. A
   wrong guess can be changed, and only decides which side of net worth it is on. */
export function guessType(name) {
  const n = String(name || "").toLowerCase();
  if (/credit|card|visa|mastercard|amex/.test(n)) return "Credit card";
  if (/save|saving|hysa|money ?market/.test(n)) return "Savings / HYSA";
  if (/check|chequing|debit/.test(n)) return "Checking";
  if (/401|403b|ira|roth|brokerage|invest/.test(n)) return "Brokerage";
  if (/mortgage/.test(n)) return "Mortgage";
  if (/auto|car loan/.test(n)) return "Auto loan";
  if (/student/.test(n)) return "Student loan";
  if (/loan/.test(n)) return "Other debt";
  return "Checking";
}

