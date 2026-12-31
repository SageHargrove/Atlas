/* Certifications: which ones you hold, which exam is next, and when one runs out.
   Not a place to study. Pure. */

/* Some common ones, for how long a pass lasts and the word postings use. Anything
   else can be typed in. */
export const CERT_CATALOG = [
  { code: "SAA", name: "AWS Solutions Architect Associate", cost: 150, validYears: 3, keyword: "aws" },
  { code: "BLS", name: "Basic Life Support", cost: 80, validYears: 2, keyword: "bls" },
  { code: "CPA", name: "Certified Public Accountant", cost: 1500, validYears: 0, keyword: "cpa" },
  { code: "CCNA", name: "Cisco CCNA", cost: 300, validYears: 3, keyword: "ccna" },
  { code: "SEC+", name: "CompTIA Security+", cost: 404, validYears: 3, keyword: "security+" },
  { code: "CPR", name: "CPR and First Aid", cost: 70, validYears: 2, keyword: "cpr" },
  { code: "CISSP", name: "ISC2 CISSP", cost: 749, validYears: 3, keyword: "cissp" },
  { code: "AZ-104", name: "Microsoft Azure Administrator", cost: 165, validYears: 1, keyword: "azure" },
  { code: "PMP", name: "Project Management Professional", cost: 555, validYears: 3, keyword: "pmp" },
  { code: "SERV", name: "ServSafe Manager", cost: 125, validYears: 5, keyword: "servsafe" },
];


const DAY = 86400e3;
const daysUntil = (iso, today) => Math.ceil((Date.parse(iso) - Date.parse(today)) / DAY);

export const catalogByCode = (code) =>
  CERT_CATALOG.find((c) => c.code.toLowerCase() === String(code || "").toLowerCase()) || null;

/* When a pass stops counting: the date they typed, or else worked out from the pass. */
export function expiryOf(cert) {
  if (cert.expiresDate) return cert.expiresDate;
  const known = catalogByCode(cert.code);
  if (cert.status === "passed" && cert.passedDate && known?.validYears) {
    const d = new Date(cert.passedDate + "T00:00:00Z");
    if (Number.isNaN(+d)) return null;
    d.setUTCFullYear(d.getUTCFullYear() + known.validYears);
    return d.toISOString().slice(0, 10);
  }
  return null;
}

/* The strip at the top of the section: everything with a date attached to it,
   soonest first, worded so the row is an instruction rather than a fact.
   Windows are generous on purpose — a renewal surfacing 90 days out costs one
   glance; one surfacing after it lapsed costs a retake fee. */
export function certAgenda(certs, today) {
  const items = [];
  for (const cert of certs || []) {
    const label = cert.code || cert.name;
    if (cert.status === "scheduled" && cert.examDate) {
      const days = daysUntil(cert.examDate, today);
      if (days < 0) items.push({ kind: "exam-passed?", days, label, text: `${label} exam date has passed — mark it passed, or reschedule` });
      else items.push({ kind: "exam", days, label, text: days === 0 ? `${label} exam is today` : `${label} exam in ${days} day${days === 1 ? "" : "s"}` });
    }
    const expiry = expiryOf(cert);
    if (cert.status === "passed" && expiry) {
      const days = daysUntil(expiry, today);
      if (days < 0) items.push({ kind: "lapsed", days, label, text: `${label} lapsed ${-days} day${days === -1 ? "" : "s"} ago` });
      else if (days <= 90) items.push({ kind: "renewal", days, label, text: `${label} renewal due in ${days} day${days === 1 ? "" : "s"}` });
    }
  }
  return items.sort((a, b) => a.days - b.days);
}

/* A cert the resume forgot still counts when a posting asks for it. */
export function withCerts(resume, certs) {
  const held = (certs || [])
    .filter((cert) => cert.status === "passed")
    .map((cert) => catalogByCode(cert.code)?.keyword || cert.code || cert.name)
    .filter(Boolean);
  if (!held.length) return String(resume || "");
  return String(resume || "") + "\nCertifications held: " + held.join(", ") + ".";
}

/* Stable presentation order: what needs action first, then the trophy shelf. */
const STATUS_ORDER = { scheduled: 0, studying: 1, planned: 2, passed: 3, expired: 4 };
export function sortCerts(certs) {
  return [...(certs || [])].sort((a, b) =>
    (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9)
    || String(a.examDate || a.passedDate || "9999").localeCompare(String(b.examDate || b.passedDate || "9999"))
    || String(a.code || a.name).localeCompare(String(b.code || b.name)));
}
