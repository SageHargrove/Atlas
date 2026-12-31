/* ------------------------------------------------------------------
   Job discovery — the half a browser artifact could never do.

   Every source here is the employer's OWN public job board API: the same
   endpoint their careers page calls to render itself. No scraping, no
   logged-in sites, no terms-of-service grey area. LinkedIn and Indeed are
   deliberately absent — they block programmatic access and say so.

   Postings are public and identical for everyone, so one shared cache
   serves all users. Only which jobs you saved, dismissed or applied to
   lives in your own file.
------------------------------------------------------------------ */
import { askFor, groupOf, kindOf } from "../client/rules/kinds.js";
import { parseBoardUrl, sanitizeBoard } from "./boardLink.js";
import { explore, initBoards, keyOf, liveBoards, refresh } from "./boards.js";
import fs from "fs";
import path from "path";

const UA = "atlas-job-finder/1.0 (personal job search; self-hosted)";
/* A few small-company boards turn away anything that doesn't look like a browser.
   The page is public either way, and every other vendor gets the honest name. */
const BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
const TIMEOUT_MS = 25000;   // a big board has hundreds of postings and needs it
const POLL_EVERY_MS = 6 * 60 * 60 * 1000;   // 4x/day is plenty; postings don't churn hourly
const BETWEEN_MS = 250;                      // be a polite guest on someone else's API
const MAX_KEEP = 5000;                       // hard ceiling on the cache
const AT_ONCE = 4;                           // boards read side by side; each is a different company
const DESC_CHARS = 700;                      // enough to keyword-match; not enough to bloat
const WORKDAY_DETAIL_CAP = 90;               // bounded extra requests per Workday board per poll
const WORKDAY_PAGE_CAP = 200;                // rows per query per Workday board (10 pages)
const JAZZ_DETAIL_CAP = 60;              // JazzHR needs one request per posting for its text
const SR_DETAIL_CAP = 60;                    // SmartRecruiters needs one request per posting for its text

/* ---------------- adapters ----------------
   Each returns a normalized posting or null. Anything that throws is caught
   by the caller and the previous cache entry for that source is kept. */

const jget = async (url, opts = {}) => {
  const r = await fetch(url, {
    ...opts,
    headers: { accept: "application/json", "user-agent": UA, ...(opts.headers || {}) },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!r.ok) throw new Error(url.slice(0, 60) + " -> " + r.status);
  return r.json();
};

const txt = (v) => String(v == null ? "" : v).replace(/<[^>]*>/g, " ").replace(/&[a-z]+;/gi, " ").replace(/\s+/g, " ").trim();

/* Read the pay out of the FULL text, then truncate — the range is always in the
   last paragraph, so doing this the other way round loses all of it. */
const withPay = (full, base) => {
  const clean = txt(full);
  const p = payFromText(clean);
  return { ...base, desc: clean.slice(0, DESC_CHARS), _full: clean, ...(p && base.comp == null ? p : {}) };
};

const ADAPTERS = {
  async greenhouse(src) {
    const j = await jget("https://boards-api.greenhouse.io/v1/boards/" + src.token + "/jobs?content=true");
    return (j.jobs || []).map((x) => withPay(x.content, {
      id: "gh:" + src.token + ":" + x.id,
      title: txt(x.title),
      location: txt(x.location?.name),
      url: x.absolute_url,
      posted: (x.first_published || x.updated_at || "").slice(0, 10),
      comp: null,
    }));
  },
  async lever(src) {
    const j = await jget("https://api.lever.co/v0/postings/" + src.token + "?mode=json");
    /* the requirements are in `lists`; `description` is only the introduction */
    const body = (x) => [x.descriptionPlain || x.description,
      ...(Array.isArray(x.lists) ? x.lists.map((l) => (l.text || "") + " " + (l.content || "")) : []),
      x.additionalPlain || x.additional || ""].filter(Boolean).join(" \n");
    return (Array.isArray(j) ? j : []).map((x) => withPay(body(x), {
      id: "lv:" + src.token + ":" + x.id,
      title: txt(x.text),
      location: txt(x.categories?.location),
      url: x.hostedUrl || x.applyUrl,
      posted: x.createdAt ? new Date(x.createdAt).toISOString().slice(0, 10) : "",
      comp: (x.salaryRange && Number(x.salaryRange.min) > 0)
        ? Math.round((Number(x.salaryRange.min) + Number(x.salaryRange.max || x.salaryRange.min)) / 2) : null,
    }));
  },
  async ashby(src) {
    const j = await jget("https://api.ashbyhq.com/posting-api/job-board/" + src.token + "?includeCompensation=true");
    return (j.jobs || []).filter((x) => x.isListed !== false).map((x) => withPay(x.descriptionPlain || x.description, {
      id: "ab:" + src.token + ":" + x.id,
      title: txt(x.title),
      location: txt(x.location),
      url: x.jobUrl || x.applyUrl,
      posted: (x.publishedAt || "").slice(0, 10),
      remoteHint: !!x.isRemote,
      comp: compFromAshby(x),
    }));
  },
  async smartrecruiters(src) {
    const j = await jget("https://api.smartrecruiters.com/v1/companies/" + src.token + "/postings?limit=100");
    const out = [];
    for (const x of (j.content || [])) {
      let full = "";
      /* the list endpoint carries no description at all, and without one the
         years-required and pay parsers have nothing to read */
      if (out.length < SR_DETAIL_CAP) {
        try {
          const d = await jget("https://api.smartrecruiters.com/v1/companies/" + src.token + "/postings/" + x.id);
          const secs = d?.jobAd?.sections || {};
          full = [secs.companyDescription?.text, secs.jobDescription?.text, secs.qualifications?.text,
            secs.additionalInformation?.text].filter(Boolean).join(" \n");
        } catch { /* one unreadable posting must not kill the board */ }
        await sleep(BETWEEN_MS);
      }
      out.push(withPay(full, {
        id: "sr:" + src.token + ":" + x.id,
        title: txt(x.name),
        location: txt([x.location?.city, x.location?.region].filter(Boolean).join(", ")),
        url: x.applyUrl || ("https://jobs.smartrecruiters.com/" + src.token + "/" + x.id),
        posted: (x.releasedDate || x.createdOn || "").slice(0, 10),
        remoteHint: !!x.location?.remote,
        comp: null,
      }));
    }
    return out;
  },
  async workable(src) {
    const j = await jget("https://apply.workable.com/api/v1/widget/accounts/" + src.token + "?details=true");
    return (j.jobs || []).map((x) => withPay([x.description, x.requirements, x.benefits].filter(Boolean).join(" \n"), {
      id: "wk:" + src.token + ":" + (x.shortcode || x.id),
      title: txt(x.title),
      location: txt([x.city, x.state || x.country].filter(Boolean).join(", ")),
      url: x.url || x.application_url,
      posted: (x.published_on || x.created_at || "").slice(0, 10),
      remoteHint: !!x.telecommuting,
      comp: null,
    }));
  },
  async recruitee(src) {
    const j = await jget("https://" + src.token + ".recruitee.com/api/offers/");
    return (j.offers || []).map((x) => withPay([x.description, x.requirements].filter(Boolean).join(" \n"), {
      id: "rc:" + src.token + ":" + x.id,
      title: txt(x.title),
      location: txt([x.city, x.country_code].filter(Boolean).join(", ")),
      url: x.careers_url || x.careers_apply_url,
      posted: (x.published_at || x.created_at || "").slice(0, 10),
      remoteHint: /remote/i.test(x.location || ""),
      comp: (Number(x.min_salary) > 0)
        ? Math.round((Number(x.min_salary) + Number(x.max_salary || x.min_salary)) / 2) : null,
    }));
  },
  /* JazzHR has no JSON, just a page with a list on it: one li.list-group-item for
     each opening, the title in the link and the place behind a map marker. */
  async jazzhr(src) {
    const base = "https://" + src.token + ".applytojob.com";
    const r = await fetch(base + "/apply/", {
      headers: { "user-agent": BROWSER_UA, accept: "text/html" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!r.ok) throw new Error("jazzhr " + src.token + " -> " + r.status);
    const html = await r.text();
    const out = [];
    for (const block of html.split(/<li class="list-group-item"/).slice(1)) {
      const a = /<a href="([^"]*\/apply\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/.exec(block);
      /* only its own pages: a link to anywhere else is not ours to follow */
      if (!a || !a[1].startsWith(base + "/")) continue;
      const loc = /fa-map-marker'><\/i>([^<]*)</.exec(block) || /fa-map-marker"><\/i>([^<]*)</.exec(block);
      out.push({
        id: "jz:" + src.token + ":" + (a[1].split("/apply/")[1] || "").split("/")[0],
        title: txt(a[2]),
        location: txt(loc ? loc[1] : ""),
        url: a[1],
        posted: "",
        comp: null,
        _path: a[1],
      });
    }
    if (src.titlesOnly) return out;
    /* the board page carries no description, and without one nothing can read
       years-required or pay — so fetch the detail, but only for rows that
       are the kind somebody is looking for */
    const keep = new Set(out.filter((p) => want.has(kindOf(p.title))).map((p) => p.id));
    let spent = 0;
    for (const p of out) {
      if (!keep.has(p.id) || spent >= JAZZ_DETAIL_CAP) { delete p._path; continue; }
      spent++;
      try {
        const d = await fetch(p._path, { headers: { "user-agent": BROWSER_UA, accept: "text/html" }, signal: AbortSignal.timeout(TIMEOUT_MS) });
        if (d.ok) {
          const dh = await d.text();
          const body = /<div[^>]*id="resumator-job-description"[^>]*>([\s\S]*?)<\/div>\s*<\/div>/i.exec(dh)
            || /<div[^>]*class="[^"]*job-description[^"]*"[^>]*>([\s\S]*?)<\/div>\s*<\/div>/i.exec(dh);
          const full = txt(body ? body[1] : dh.replace(/<script[\s\S]*?<\/script>/gi, ""));
          if (full) {
            p.desc = full.slice(0, DESC_CHARS);
            p._full = full;
            const pay = payFromText(full);
            if (pay) Object.assign(p, pay);
          }
        }
      } catch { /* one unreadable posting must not kill the board */ }
      delete p._path;
      await sleep(BETWEEN_MS);
    }
    return out;
  },
  /* Workday's careers page draws itself from this. Tenant and site have to be exact,
     so they come from an address and never from a guess. */
  async workday(src) {
    const base = "https://" + src.tenant + "." + (src.wd || "wd1") + ".myworkdayjobs.com";
    const out = [];
    const seenIds = new Set();
    /* its search is a plain word match, so ask once for each kind of work */
    const queries = [...new Set([...want].map(askFor).filter(Boolean))].slice(0, 6);
    for (const query of queries)
    for (let offset = 0; offset < WORKDAY_PAGE_CAP; offset += 20) {
      const j = await jget(base + "/wday/cxs/" + src.tenant + "/" + src.site + "/jobs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ appliedFacets: {}, limit: 20, offset, searchText: query }),
      });
      const rows = j.jobPostings || [];
      for (const x of rows) {
        const rid = "wd:" + src.tenant + ":" + (x.bulletFields?.[0] || x.externalPath);
        if (seenIds.has(rid)) continue;
        seenIds.add(rid);
        out.push({
          id: "wd:" + src.tenant + ":" + (x.bulletFields?.[0] || x.externalPath),
          title: txt(x.title),
          location: txt(x.locationsText),
          url: base + "/en-US/" + src.site + (x.externalPath || ""),
          posted: postedFromWorkday(x.postedOn),
          desc: txt(x.subtitle),
          _path: x.externalPath,
        });
      }
      if (rows.length < 20 || offset + 20 >= (j.total || 0)) break;
      await sleep(BETWEEN_MS);
    }

    /* the list has one line about each job; the pay and the years are a request away */
    const keep = out.filter((p) => want.has(kindOf(p.title)));
    let spent = 0;
    for (const p of out) {
      if (!keep.some((k) => k.id === p.id) || spent >= WORKDAY_DETAIL_CAP) { delete p._path; continue; }
      try {
        const dj = await jget(base + "/wday/cxs/" + src.tenant + "/" + src.site + p._path);
        const full = txt(dj?.jobPostingInfo?.jobDescription);
        if (full) {
          p.desc = full.slice(0, DESC_CHARS);
          p._full = full;
          const pay = payFromText(full);
          if (pay) Object.assign(p, pay);
        }
        spent++;
      } catch { /* one unreachable detail page must not lose the posting */ }
      delete p._path;
      await sleep(120);
    }
    return out;
  },
};

/* Pay-transparency laws mean a large share of postings now
   state a real range — but always in the last paragraph, so truncating the
   description from the top threw every one of them away. This runs on the FULL
   text before truncation.

   Deliberately conservative: two amounts, a separator, both landing in a sane
   annual salary band. A single number is ignored (could be revenue, equity, a
   bonus cap), and hourly rates are only annualised when the text says hour. */
const PAY_RANGE = /\$\s?(\d{1,3}(?:[,.]\d{3})*(?:\.\d+)?)\s?([kK])?\s*(?:-|–|—|to|through)\s*\$?\s?(\d{1,3}(?:[,.]\d{3})*(?:\.\d+)?)\s?([kK])?/g;
const PAY_CONTEXT = /salary|compensation|pay range|base pay|base salary|hiring range|target range|annual(?:ized)? (?:pay|salary|rate)|\bUSD\b|per hour|hourly|\/\s?hr\b/i;
/* "Save clients $100,000 - $200,000 per year in licensing" is money the JOB
   saves, not money it pays. Checked in a window around each match rather than
   across the whole document, because a real posting mentions both. */
const NOT_PAY = /\b(sav(?:e|ed|ing|ings)|revenue|arr\b|budget|funding|raised|series [a-e]\b|contract value|cost|spend|deal|portfolio|assets under)\b/i;
export function payFromText(text) {
  const t = String(text || "");
  if (!t || !PAY_CONTEXT.test(t)) return null;
  const hourly = /per hour|hourly|\/\s?hr\b|an hour/i.test(t);
  const out = [];
  PAY_RANGE.lastIndex = 0;
  let m;
  while ((m = PAY_RANGE.exec(t))) {
    const near = t.slice(Math.max(0, m.index - 90), m.index + m[0].length + 40);
    if (NOT_PAY.test(near) || !PAY_CONTEXT.test(near)) continue;
    const num = (v, k) => {
      let n = Number(String(v).replace(/,/g, ""));
      if (k) n *= 1000;
      /* "$120.5K" and "$120,000" both land right; a bare "120" with a k suffix
         missing is ambiguous, so anything under 1000 is treated as hourly-ish */
      return n;
    };
    let lo = num(m[1], m[2]), hi = num(m[3], m[4]);
    if (hourly && lo < 400 && hi < 400) { lo *= 2080; hi *= 2080; }
    if (!(lo > 0) || !(hi >= lo)) continue;
    if (lo < 25000 || hi > 900000) continue;   // not a salary: equity, revenue, a cap
    out.push({ lo, hi });
  }
  if (!out.length) return null;
  /* several ranges usually means multiple geographic tiers — take the widest
     span's midpoint rather than the first one, which is often the cheapest zone */
  const best = out.sort((a, b) => (b.hi - b.lo) - (a.hi - a.lo))[0];
  return { comp: Math.round((best.lo + best.hi) / 2), compLow: Math.round(best.lo), compHigh: Math.round(best.hi) };
}

function compFromAshby(x) {
  const t = x.compensation?.compensationTierSummary || x.compensation?.summary;
  if (!t) return null;
  const p = payFromText(String(t) + " salary");   // the summary is bare, so give the context matcher something
  return p ? p.comp : null;
}
/* Workday says "Posted 3 Days Ago" / "Posted Today", not a date */
function postedFromWorkday(s) {
  const m = /(\d+)\s*\+?\s*day/i.exec(s || "");
  const d = new Date();
  if (/today/i.test(s || "")) return d.toISOString().slice(0, 10);
  if (m) d.setDate(d.getDate() - Number(m[1]));
  else if (/(\d+)\s*\+?\s*month/i.test(s || "")) d.setMonth(d.getMonth() - Number(RegExp.$1));
  else return "";
  return d.toISOString().slice(0, 10);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------------- which employers ----------------
   Only so a brand new server has something in its first sweep: well-known boards in
   a few different fields. Everything after that is found (see boards.js) or added
   by the person using it. */
export const SEED_SOURCES = [
  { company: "Stripe", kind: "greenhouse", token: "stripe", cat: "bigtech" },
  { company: "Cloudflare", kind: "greenhouse", token: "cloudflare", cat: "bigtech" },
  { company: "Datadog", kind: "greenhouse", token: "datadog", cat: "bigtech" },
  { company: "GitLab", kind: "greenhouse", token: "gitlab", cat: "bigtech" },
  { company: "Twilio", kind: "greenhouse", token: "twilio", cat: "bigtech" },
  { company: "Affirm", kind: "greenhouse", token: "affirm", cat: "financial" },
  { company: "Coinbase", kind: "greenhouse", token: "coinbase", cat: "financial" },
  { company: "Boeing", kind: "workday", tenant: "boeing", wd: "wd1", site: "External_Careers", cat: "enterprise" },
  { company: "McKesson", kind: "workday", tenant: "mckesson", wd: "wd3", site: "External_Careers", cat: "enterprise" },
  { company: "PNC", kind: "workday", tenant: "pnc", wd: "wd5", site: "External", cat: "financial" },
  { company: "3M", kind: "workday", tenant: "3m", wd: "wd1", site: "Search", cat: "enterprise" },
];

/* What one board has open, as cheaply as each vendor allows: titles and places, no
   descriptions. Enough to tell whether a company is worth reading in full. */
const TITLES = {
  greenhouse: async (b) => { const j = await jget("https://boards-api.greenhouse.io/v1/boards/" + b.token + "/jobs"), l = j.jobs || []; let name = l.find((x) => x.company_name)?.company_name; if (!name && l.some((x) => kindOf(x.title))) name = (await jget("https://boards-api.greenhouse.io/v1/boards/" + b.token).catch(() => ({}))).name; return { name, jobs: l.map((x) => ({ title: x.title, location: x.location?.name })) }; },
  lever: async (b) => ({ jobs: (await jget("https://api.lever.co/v0/postings/" + b.token + "?mode=json")).map((x) => ({ title: x.text, location: x.categories?.location })) }),
  ashby: async (b) => ({ jobs: ((await jget("https://api.ashbyhq.com/posting-api/job-board/" + b.token)).jobs || []).map((x) => ({ title: x.title, location: x.location })) }),
  smartrecruiters: async (b) => { const l = (await jget("https://api.smartrecruiters.com/v1/companies/" + b.token + "/postings?limit=100")).content || []; return { name: l[0]?.company?.name, jobs: l.map((x) => ({ title: x.name, location: [x.location?.city, x.location?.region, x.location?.country].filter(Boolean).join(", ") })) }; },
  workable: async (b) => { const j = await jget("https://apply.workable.com/api/v1/widget/accounts/" + b.token); return { name: j.name, jobs: (j.jobs || []).map((x) => ({ title: x.title, location: [x.city, x.state, x.country].filter(Boolean).join(", ") })) }; },
  recruitee: async (b) => { const l = (await jget("https://" + b.token + ".recruitee.com/api/offers/")).offers || []; return { name: l[0]?.company_name, jobs: l.map((x) => ({ title: x.title, location: x.location })) }; },
  jazzhr: async (b) => ({ jobs: (await ADAPTERS.jazzhr({ ...b, company: b.token, titlesOnly: true })).map((x) => ({ title: x.title, location: x.location })) }),
  workday: async (b) => { const j = await jget("https://" + b.tenant + "." + b.wd + ".myworkdayjobs.com/wday/cxs/" + b.tenant + "/" + b.site + "/jobs", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ appliedFacets: {}, limit: 20, offset: 0, searchText: "" }) }); return { jobs: (j.jobPostings || []).map((x) => ({ title: x.title, location: x.locationsText })) }; },
};
const abroad = (l) => NON_US.test(String(l || "")) && !US_WORDS.test(String(l || "")) && !US_STATES.test(String(l || ""));

/* ---------------- reading a posting ---------------- */
/* A ladder rather than junior/senior, so it fits somebody starting out and somebody
   twenty years in. Checked top-down — "Senior Director" is a director, and
   "Associate Principal" is a principal, which a naive /associate/ match called
   entry level. */
export const LEVELS = ["intern", "entry", "mid", "senior", "lead", "principal", "executive"];

/* Numbered titles are how most large employers actually band roles, and getting
   them wrong misfiles whole companies. They were being read inconsistently:
   roman II landed in senior (because "ii" sat in the seniority word list) while
   arabic 3 and 4 landed in mid (because digits weren't read at all) — so
   "Software Engineer II" outranked "Data Analyst 4".

   One rung per number, romans and digits treated identically:
     I / 1    entry
     II / 2   mid
     III / 3  senior
     IV / 4   senior
     V / 5+   lead */
const ROMAN = { i: 1, ii: 2, iii: 3, iv: 4, v: 5 };
const NUM_RUNG = { 1: "entry", 2: "mid", 3: "senior", 4: "senior", 5: "lead" };
const NUMBERED = /\b(?:analyst|engineer|specialist|consultant|administrator|architect|associate|officer|technician|developer|scientist)\s*[-–]?\s*(i{1,3}|iv|v|[1-5])\b/i;
const EXPLICIT_LEVEL = /\b(?:level|lvl|tier|band|grade)\s*[-–]?\s*(i{1,3}|iv|v|[1-5])\b/i;
function numberedRung(title) {
  const m = EXPLICIT_LEVEL.exec(title) || NUMBERED.exec(title);
  if (!m) return null;
  const raw = m[1].toLowerCase();
  return NUM_RUNG[ROMAN[raw] ?? Number(raw)] || null;
}

const LADDER = [
  ["executive", /\b(chief|c[teifos]o\b|vice president|\bvp\b|svp|evp|head of|director|dir\.?)\b/i],
  ["principal", /\b(principal|distinguished|fellow|staff)\b/i],
  ["lead", /\b(lead|manager|mgr\.?|supervisor)\b/i],
  ["senior", /\b(senior|sr\.?)\b/i],
];
const ENTRY_WORDS = /\b(new ?grad|graduate|entry[- ]level|junior|jr\.?|early career|university|campus|rotational|residency)\b|\bassociate\b(?!\s+(principal|director|vp|partner|manager))/i;

/* Says whether the level was STATED or only a guess. A plain "Engineer" with no band
   and no years is a job of unknown level, not a mid-level one, and most postings
   don't label themselves. When the title says nothing the body usually does, and
   then the pay; both are marked as a guess. */
const SCOPE_HIGH = /\b(mentor|coach|set (?:the )?(?:technical )?(?:strategy|direction|vision)|define the roadmap|manage a team|lead a team|people manager|direct reports|org[- ]wide|company[- ]wide|drive alignment across|principal[- ]level)\b/i;
const SCOPE_LOW = /\b(no prior experience|entry[- ]level|recent graduate|new graduate|0[-–]2 years|1[-–]2 years|under (?:the )?(?:direct )?supervision|will learn|training (?:will be )?provided|early[- ]career|rising (?:junior|senior)|pursuing a (?:bachelor|b\.?s\.?))\b/i;
/* National midpoints for security and technology work, so only those are read this
   way. Pay is a coarse signal, and the bands are wide. */
const PAY_BANDS = [[92000, "entry"], [125000, "mid"], [170000, "senior"], [225000, "lead"], [Infinity, "principal"]];
const CAT_PAY_SCALE = { quant: 1.7, bigtech: 1.35, financial: 1.05, enterprise: 1, consulting: 0.92 };

function inferLevel(text, comp, cat, tech) {
  const t = String(text || "");
  if (SCOPE_LOW.test(t)) return { level: "entry", basis: "scope" };
  if (SCOPE_HIGH.test(t)) return { level: "lead", basis: "scope" };
  if (comp > 0 && tech) {
    /* the same pay is a senior in one industry and a beginner in another */
    const norm = comp / (CAT_PAY_SCALE[cat] || 1);
    for (const [ceiling, level] of PAY_BANDS) if (norm < ceiling) return { level, basis: "pay" };
  }
  return null;
}

function levelOf(title, years) {
  /* an internship is an internship even when titled "Software Engineering Intern,
     Senior Platform Team", so it wins over everything else in the title */
  if (/\b(intern|internship|co-?op|apprentice|trainee)\b/i.test(title)) return { level: "intern", sure: true };
  /* an explicit seniority word beats the number: "Senior Data Analyst 1" is a
     senior role at a company whose band-1 happens to be its senior band */
  for (const [name, re] of LADDER) if (re.test(title)) return { level: name, sure: true };
  const numbered = numberedRung(title);
  if (numbered) return { level: numbered, sure: true };
  if (ENTRY_WORDS.test(title)) return { level: "entry", sure: true };
  if (years != null) return { level: years >= 8 ? "principal" : years >= 5 ? "senior" : years <= 2 ? "entry" : "mid", sure: true };
  return { level: "mid", sure: false };
}
const CLEARED = /\b(clearance|ts\/sci|top secret|secret clearance|polygraph|poly\b|dod 8570|public trust)\b/i;
const REMOTE = /\b(remote|work from home|wfh|distributed|anywhere)\b/i;
/* Must be tied to experience: "in the last 2 years" is not a requirement. */
const YEARS = /(\d+)\s*\+?\s*(?:(?:-|–|to)\s*\d+\s*)?years?[’']?s?\s+(?:of\s+)?(?:[\w-]+\s+){0,3}?experience|(?:experience|background)\s*(?:of|:)?\s*(\d+)\s*\+?\s*years?|minimum\s+(?:of\s+)?(\d+)\s*\+?\s*years?/i;
/* The highest number asked for, because that is the one they filter on. */
const yearsFrom = (text) => {
  const t = String(text || "");
  const re = new RegExp(YEARS.source, "gi");
  let m, best = null;
  while ((m = re.exec(t))) {
    const n = Number(m[1] ?? m[2] ?? m[3]);
    /* 30 years of experience is a typo or a company anniversary, not a requirement */
    if (Number.isFinite(n) && n >= 0 && n <= 25 && (best == null || n > best)) best = n;
  }
  return best;
};

/* Noticed rather than dropped, so what to do with it stays the person's call. */
const US_STATES = /\b(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC)\b/;
const US_WORDS = /\b(united states|usa|u\.s\.|remote - us|us remote|america)\b/i;
const NON_US = /\b(india|bengaluru|bangalore|ireland|dublin|spain|barcelona|madrid|germany|berlin|munich|france|paris|netherlands|amsterdam|poland|krakow|warsaw|romania|bucharest|israel|tel aviv|japan|tokyo|singapore|australia|sydney|melbourne|canada|toronto|vancouver|ontario|london|united kingdom|uk\b|scotland|switzerland|zurich|sweden|stockholm|brazil|sao paulo|mexico|costa rica|philippines|manila|china|shanghai|korea|seoul|hong kong|taiwan|dubai|uae|south africa|argentina|chile|colombia|portugal|lisbon|italy|milan|czech|prague|hungary|budapest|denmark|copenhagen|norway|oslo|finland|helsinki|austria|vienna|belgium|brussels|greece|athens|turkey|istanbul|vietnam|thailand|malaysia|indonesia|new zealand)\b/i;

const SEASONAL = /\b(seasonal|temporary|temp|intern(?:ship)?s?|part[- ]time)\b/i;
export function classifyPosting(p, cat) {
  const title = p.title || "";
  const loc = p.location || "";
  /* _full is the untruncated description, carried only this far — it never
     reaches the cache, where 500 postings x 20KB would be a 10MB file. */
  const full = p._full || p.desc || "";
  const hay = title + " " + loc + " " + full;
  const family = kindOf(title); if (!family) return null;

  const years = yearsFrom(full);
  const stated = levelOf(title, years);
  /* Read the pay here too rather than trusting the adapter to have done it —
     inference that silently no-ops when a caller skips a step is worse than
     inference that doesn't exist. */
  const comp = p.comp != null ? p.comp : (payFromText(full)?.comp ?? null);
  /* three states, not two: stated in the title, inferred from the body or the
     pay, or genuinely unknown. Collapsing the last two is what made so many postings
     silently claim to be mid-level. */
  const tech = ["Security", "Technology"].includes(groupOf(family)), guess = stated.sure ? null : inferLevel(full, comp, cat, tech);
  const level = guess ? guess.level : stated.level;

  const remote = !!p.remoteHint || REMOTE.test(loc) || REMOTE.test(title);
  const nonUs = NON_US.test(loc);
  const { _full, ...rest } = p;
  return {
    ...rest,
    comp,
    family,
    seasonal: SEASONAL.test(title),
    level,
    levelSure: stated.sure,
    levelBasis: stated.sure ? "stated" : guess ? guess.basis : null,
    remote,
    /* a remote listing with no country signal is assumed US-eligible rather than
       hidden — being wrong here costs a glance, hiding a real job costs the job */
    us: !nonUs && (US_STATES.test(loc) || US_WORDS.test(loc) || remote || !loc),
    clearance: CLEARED.test(hay),
    /* "Needs a clearance" splits into two very different facts for someone who
       doesn't hold one. "Able to obtain" means the employer sponsors the
       investigation — routine for junior defense roles, and a wait rather than
       a wall. "Active/current required" means they need someone cleared TODAY
       and won't wait 6-18 months for an SSBI. The distinction decides whether
       applying is reasonable, so it can't stay collapsed into one boolean. */
    clearanceNeed: !CLEARED.test(hay) ? null
      : /\b(?:able|ability|eligib\w+)\s+to\s+obtain|obtain\s+and\s+maintain|sponsor\w*\s+(?:a\s+|for\s+)?(?:security\s+)?clearance|clearance\s+sponsor|willing(?:ness)?\s+to\s+(?:undergo|obtain)/i.test(hay) ? "sponsor"
      : /\bactive\s+(?:ts|secret|top.secret|dod|sci)|current(?:ly)?\s+(?:hold|possess|active)|must\s+(?:hold|have|possess)\s+(?:an?\s+)?(?:active|current)|clearance\s+(?:is\s+)?required\s+(?:at|prior|upon)/i.test(hay) ? "active"
      : "unclear",
    yearsReq: years,
  };
}

/* ---------------- the poll ---------------- */

let CACHE_PATH = "";
let timer = null;
let running = false;
const readCache = () => { try { return JSON.parse(fs.readFileSync(CACHE_PATH, "utf8")); } catch { return { jobs: [], sources: {}, lastRun: null }; } };
const writeCache = (v) => {
  fs.writeFileSync(CACHE_PATH + ".tmp", JSON.stringify(v), { mode: 0o600 });
  fs.renameSync(CACHE_PATH + ".tmp", CACHE_PATH);
};

/* Setting the cache path is separate from scheduling the poll on purpose: with
   JOB_POLL=0 the server still has to be able to SERVE the last poll's results.
   Tying the two together made the feed return nothing at all whenever polling
   was disabled, which looked like "no jobs found" rather than a misconfiguration. */
export function initCache(dataDir) { CACHE_PATH = path.join(dataDir, "jobs-cache.json"); initBoards(dataDir); }
/* read once and kept until the file changes: it can be several megabytes, and every screen asks */
let held = null, heldAt = "";
export function getCache() {
  if (!CACHE_PATH) return { jobs: [], sources: {}, lastRun: null };
  let at = ""; try { const s = fs.statSync(CACHE_PATH); at = s.mtimeMs + ":" + s.size; } catch { return readCache(); }
  if (at !== heldAt) { held = readCache(); heldAt = at; }
  return held;
}

/* What a kind of work pays at a level, from the postings that say. Median, not mean:
   one very high number shouldn't drag the rest up. It takes three to say anything. */
const MIN_SAMPLES = 3;
function buildPayStats(jobs) {
  const by = {}, out = {};
  for (const j of jobs) if (j.comp > 0 && !j.compEst) (by[j.family + "|" + j.level] ||= []).push(j.comp);
  for (const [k, l] of Object.entries(by)) {
    if (l.length < MIN_SAMPLES) continue;
    l.sort((a, b) => a - b); const m = Math.floor(l.length / 2);
    out[k] = Math.round((l.length % 2 ? l[m] : (l[m - 1] + l[m]) / 2) / 500) * 500; out[k + "|n"] = l.length;
  }
  return out;
}

/* the kinds of work anybody on this server is looking for. Nothing else is kept, and
   with nobody looking nothing is fetched at all */
let want = new Set();
export async function pollAll(extraSources = [], onlyCompanies = null, kinds = []) {
  if (running) return { skipped: "already running" };
  if (!kinds.length) return { skipped: "nobody has picked a kind of work yet" };
  want = new Set(kinds);
  running = true;
  const started = Date.now();
  const prev = readCache();
  const prevById = new Map((prev.jobs || []).map((j) => [j.id, j]));
  /* Fast lane: a partial poll over just the boards someone is actually
     targeting, so "posted today" on a target can mean caught within the hour
     instead of within six. Everything not polled this round carries over
     from the previous cache untouched — a partial poll must never look like
     those employers closed all their roles. */
  const named = [...SEED_SOURCES, ...extraSources], taken = new Set(named.map(keyOf)), called = new Set(named.map((s) => s.company.toLowerCase()));
  /* one company can have two boards, or share its name with another: the poll keeps count by name */
  const found = liveBoards(want).filter((s) => !taken.has(keyOf(s))).map((s) => ({ ...s, company: called.has(s.company.toLowerCase()) ? s.company + " (" + s.kind + ")" : (called.add(s.company.toLowerCase()), s.company) }));
  let sources = [...named, ...found];
  const partial = !!(onlyCompanies && onlyCompanies.size);
  if (partial) sources = sources.filter((s) => onlyCompanies.has(String(s.company).toLowerCase()));
  const kept = [];
  const report = {};
  const today = new Date().toISOString().slice(0, 10);

  let turn = 0;
  await Promise.all(Array.from({ length: AT_ONCE }, async () => { while (turn < sources.length) {
    const src = sources[turn++], key = src.company;
    try {
      const raw = await ADAPTERS[src.kind](src);
      const hits = [];
      for (const p of raw) {
        const c = classifyPosting(p, src.cat);
        if (!c || !want.has(c.family)) continue;
        const was = prevById.get(c.id);
        /* Age is a real signal: a req that has sat open for months is often
           filled, frozen, or an evergreen pipeline posting rather than a live
           opening. Surfaced, not hidden — some of them are genuinely still open. */
        const seen = c.posted || was?.firstSeen || today;
        const days = Math.round((Date.parse(today) - Date.parse(seen)) / 86400000);
        hits.push({ ...c, company: src.company, cat: src.cat || "enterprise", source: src.kind,
          firstSeen: was?.firstSeen || today, seenTs: was?.seenTs || Date.now(),
          ageDays: Number.isFinite(days) && days >= 0 ? days : null });
      }
      kept.push(...hits);
      report[key] = { ok: true, scanned: raw.length, matched: hits.length };
    } catch (e) {
      /* one dead board must not wipe out its postings or stop the others */
      const stale = (prev.jobs || []).filter((j) => j.company === key);
      kept.push(...stale);
      report[key] = { ok: false, error: String(e.message || e).slice(0, 120), stale: stale.length };
    }
    await sleep(BETWEEN_MS);
  } }));

  if (partial) {
    const polled = new Set(sources.map((x) => x.company));
    kept.push(...(prev.jobs || []).filter((j) => !polled.has(j.company)));
    /* and so do the boards this round didn't touch */
    for (const [k, v] of Object.entries(prev.sources || {})) if (!polled.has(k)) report[k] = v;
  }
  /* newest first, then trim — a cache that grows forever is a disk leak */
  kept.sort((a, b) => (b.posted || b.firstSeen || "").localeCompare(a.posted || a.firstSeen || ""));
  const jobs = kept.slice(0, MAX_KEEP);
  const payStats = buildPayStats(jobs);
  /* Fill in what the posting didn't say, from what comparable postings DID say.
     Marked estimated so the UI can label it — but every row having a number
     beats most rows having a dash, because a dash can't be sorted or filtered. */
  for (const j of jobs) {
    if (j.comp > 0) continue;
    const typical = payStats[j.family + "|" + j.level];
    if (typical) { j.comp = typical; j.compEst = true; }
  }
  const seen = new Set(jobs.map((j) => j.id));
  const added = jobs.filter((j) => !prevById.has(j.id)).length;
  const closed = (prev.jobs || []).filter((j) => !seen.has(j.id)).length;

  /* ---- reposts ----------------------------------------------------------
     A requisition that is closed and reopened gets a fresh id and a fresh
     posted date, which resets the "days old" counter the reader is using to
     judge it. Same employer, same title, new id: that is a repost, and a role
     that reappears on a metronome is usually a pipeline-farming advert rather
     than a job someone is trying to fill. Atlas polls the same boards every
     six hours, so it is uniquely placed to notice — it just wasn't looking. */
  const reg = { ...(prev.titles || {}) };
  const tkey = (j) => (j.company + "|" + String(j.title || "").toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim());
  for (const j of jobs) {
    const k = tkey(j);
    const r = reg[k] || { first: j.firstSeen || today, ids: [], reposts: 0, gone: null };
    if (!r.ids.includes(j.id)) {
      /* a NEW id for a title we already had, after the old one vanished */
      if (r.ids.length && r.gone) { r.reposts += 1; r.lastRepost = today; }
      r.ids.push(j.id);
      if (r.ids.length > 8) r.ids = r.ids.slice(-8);
    }
    r.gone = null;
    r.lastSeen = today;
    reg[k] = r;
  }
  /* mark titles whose every id has disappeared, so a later reappearance counts */
  for (const [k, r] of Object.entries(reg)) {
    if (r.lastSeen !== today && !r.gone) r.gone = today;
    /* forget anything untouched for a year rather than growing without bound */
    if (r.lastSeen && (Date.parse(today) - Date.parse(r.lastSeen)) > 365 * 86400000) delete reg[k];
  }
  /* hand each posting its own history */
  for (const j of jobs) {
    const r = reg[tkey(j)];
    if (!r) continue;
    j.reposts = r.reposts || 0;
    j.firstEverSeen = r.first;
    const trueAge = Math.round((Date.parse(today) - Date.parse(r.first)) / 86400000);
    if (Number.isFinite(trueAge) && trueAge >= 0) j.trueAgeDays = trueAge;
  }

  writeCache({ jobs, sources: report, payStats, titles: reg,
    lastRun: new Date().toISOString(), took: Date.now() - started, added, closed });
  running = false;
  return { total: jobs.length, added, closed, took: Date.now() - started,
    withRealPay: jobs.filter((j) => j.comp > 0 && !j.compEst).length };
}

export function startPolling(dataDir, extraSourcesFn, targetsFn, kindsFn) {
  initCache(dataDir);
  const run = () => pollAll(extraSourcesFn ? extraSourcesFn() : [], null, kindsFn())
    .then((r) => console.log("job poll:", JSON.stringify(r)))
    .catch((e) => console.error("job poll failed:", e.message));
  /* The fast lane: boards belonging to companies someone is actually tracking
     get re-polled hourly. Speed-to-application is the one thing the auto-apply
     services are right about - the counter to a thousand bot applications is
     being the first HUMAN one, and that means catching the posting in its
     first hour, not its sixth. */
  const fast = () => {
    const t = targetsFn ? targetsFn() : null;
    if (!t || !t.size) return;
    pollAll(extraSourcesFn ? extraSourcesFn() : [], t, kindsFn())
      .then((r) => { if (!r.skipped) console.log("fast-lane poll:", JSON.stringify(r)); })
      .catch((e) => console.error("fast-lane poll failed:", e.message));
  };
  /* Between polls: ask for employers once a month, and look through a few hundred
     new ones after each sweep. It never runs on top of itself. */
  let looking = false;
  const widen = async () => {
    if (looking || !kindsFn().length) return;
    looking = true;
    try {
      const today = new Date().toISOString().slice(0, 10), r = await refresh(today, { parse: parseBoardUrl, clean: sanitizeBoard }).catch((e) => ({ trouble: e.message }));
      if (!r.skipped) console.log("employers:", JSON.stringify(r));
      const x = await explore(today, { titles: (b) => TITLES[b.kind](b), kind: (j) => (abroad(j.location) ? "" : kindOf(j.title)), skip: new Set(SEED_SOURCES.map(keyOf)) }, { until: Date.now() + 25 * 60e3 });
      console.log("looked through:", JSON.stringify(x));
    } catch (e) { console.error("finding employers failed:", e.message); }
    looking = false;
  };
  setTimeout(widen, 90000).unref();
  setInterval(widen, POLL_EVERY_MS).unref();
  /* a boot-time poll would fight the app for the event loop during startup */
  setTimeout(run, 20000).unref();
  timer = setInterval(run, POLL_EVERY_MS);
  timer.unref();
  const fastTimer = setInterval(fast, 60 * 60 * 1000);
  fastTimer.unref();
}

