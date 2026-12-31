/* A link to an employer's job board, turned into something that can be asked. Pure.

   These end up in the addresses the server fetches, so every part is held to the
   letters a real one uses. Anything else could point it at a machine of its own
   choosing instead, and what came back would be shown to everybody here. */
const ADAPTER_KINDS = new Set([
  "greenhouse", "lever", "ashby", "workday", "smartrecruiters",
  "workable", "recruitee", "jazzhr",
]);
const TOKENish = /^[a-z0-9][a-z0-9_.-]{0,62}$/i;
const SITEish = /^[A-Za-z0-9_-]{1,64}$/;
export function sanitizeBoard(src) {
  if (!src || typeof src !== "object") return null;
  const kind = String(src.kind || "");
  if (!ADAPTER_KINDS.has(kind)) return null;
  const company = String(src.company || "").slice(0, 80);
  if (!company.trim()) return null;
  const out = { company, kind, cat: /^[a-z-]{1,24}$/i.test(String(src.cat || "")) ? src.cat : "other" };
  if (kind === "workday") {
    if (!TOKENish.test(String(src.tenant || "")) || !/^wd\d{1,3}$/.test(String(src.wd || "")) || !SITEish.test(String(src.site || "")))
      return null;
    out.tenant = String(src.tenant); out.wd = String(src.wd); out.site = String(src.site);
  } else {
    if (!TOKENish.test(String(src.token || ""))) return null;
    out.token = String(src.token);
  }
  return out;
}

export function parseBoardUrl(raw, company) {
  const u = String(raw || "").trim();
  let m;
  if ((m = /greenhouse\.io\/(?:embed\/job_board\?for=)?([a-z0-9_-]+)/i.exec(u)) || (m = /boards-api\.greenhouse\.io\/v1\/boards\/([a-z0-9_-]+)/i.exec(u)))
    return { kind: "greenhouse", token: m[1].toLowerCase() };
  if ((m = /(?:jobs|api)\.lever\.co\/(?:v0\/postings\/)?([a-z0-9_-]+)/i.exec(u)))
    return { kind: "lever", token: m[1].toLowerCase() };
  if ((m = /ashbyhq\.com\/(?:posting-api\/job-board\/)?([a-z0-9_.-]+)/i.exec(u)))
    return { kind: "ashby", token: m[1].toLowerCase() };
  if ((m = /https?:\/\/([a-z0-9-]+)\.(wd\d{1,3})\.myworkdayjobs\.com\/(?:[a-z]{2}-[A-Z]{2}\/)?([A-Za-z0-9_-]+)/i.exec(u)))
    return { kind: "workday", tenant: m[1].toLowerCase(), wd: m[2].toLowerCase(), site: m[3] };
  if ((m = /jobs\.smartrecruiters\.com\/([a-z0-9_-]+)/i.exec(u)) || (m = /api\.smartrecruiters\.com\/v1\/companies\/([a-z0-9_-]+)/i.exec(u)))
    return { kind: "smartrecruiters", token: m[1] };
  if ((m = /(?:apply|jobs)\.workable\.com\/(?:api\/v1\/widget\/accounts\/)?([a-z0-9_-]+)/i.exec(u)))
    return { kind: "workable", token: m[1].toLowerCase() };
  if ((m = /https?:\/\/([a-z0-9-]+)\.recruitee\.com/i.exec(u)))
    return { kind: "recruitee", token: m[1].toLowerCase() };
  if ((m = /https?:\/\/([a-z0-9-]+)\.applytojob\.com/i.exec(u)))
    return { kind: "jazzhr", token: m[1].toLowerCase() };
  return null;
}

