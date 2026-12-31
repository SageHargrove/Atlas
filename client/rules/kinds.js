/* The kinds of work there are, as far as a job title can say. One list for the
   search, the settings and the scoring, so they can't disagree. Nobody starts with
   any of them picked: what somebody looks for is theirs to say.

   Read top to bottom and the first match wins, so the narrow ones come first. */
const S = "Security", T = "Technology", B = "Business", C = "Care and science", H = "Hands-on";
const w = (s) => new RegExp("\\b(?:" + s + ")", "i");

/* key, name, group, title, and what to type into a search box that has no list */
export const KINDS = [
  ["iam", "Identity and access", S, w("iam\\b|iga\\b|pam\\b|identity (?!theft)|identity$|access manage|access govern|privileged access|directory services|single sign"), "identity access management"],
  ["soc", "Security operations", S, w("soc\\b|security operations|incident response|threat (?:hunt|intel|detect|analy|research)|detection|siem\\b|malware|forensic"), "security operations"],
  ["security", "Cybersecurity", S, w("penetration test|pen ?test|red team|vulnerability|bug bounty|appsec|devsecops|cryptograph|firewall|infosec|cyber(?! security officer)|(?:application|product|cloud|network|infrastructure|offensive|information) security(?! officer)|security (?:software )?(?:engineer|architect|developer|analyst|specialist|consultant|administrator|advisor)"), "cybersecurity"],
  ["grc", "Risk and compliance", S, w("grc\\b|governance|compliance|risk (?:analyst|manager|specialist|consultant)|(?:information |systems? |cyber ?)+security officer|auditor|audit\\b|privacy"), "compliance"],
  ["care", "Animals and wildlife", C, w("zoo ?keeper|animal (?:care|keeper|husbandry|trainer|welfare)|keeper|zoologist|aquarist|aviculturist|veterinar|kennel|groomer|conservation|wildlife|rehabilitat|ecolog|field biolog|sanctuary|park ranger|forest"), "animal care"],
  ["health", "Healthcare", C, w("nurse|nursing|rn\\b|lpn\\b|cna\\b|medical|clinical|physician|therapist|pharmac|caregiver|dental|patient|paramedic|surg|radiolog|phlebotom"), "nurse"],
  ["teaching", "Teaching", C, w("teacher|tutor|instructor|professor|lecturer|curriculum|teaching|school counselor|librarian"), "teacher"],
  ["data", "Data and analytics", T, w("data (?:analyst|scientist|engineer|architect|science|analytics)|analytics|machine learning|ml engineer|business intelligence|statistician|ai (?:engineer|researcher)"), "data analyst"],
  ["science", "Science and lab", C, w("scientist|laboratory|lab (?:tech|assistant|manager)|chemist|biologist|microbiolog|research (?:associate|assistant|technician)|geolog|physicist"), "scientist"],
  ["software", "Software", T, w("software|(?:back|front)[- ]?end|full[- ]?stack|web developer|mobile (?:engineer|developer)|ios\\b|android|devops|site reliability|sre\\b|platform engineer|programmer|game developer|qa (?:engineer|analyst|tester)|developer"), "software engineer"],
  ["it", "IT support and systems", T, w("help ?desk|it (?:support|technician|specialist|administrator|manager)|desktop support|technical support|systems? (?:administrator|engineer)|sysadmin|network (?:engineer|administrator|technician)|database administrator"), "IT support"],
  ["design", "Design", T, w("(?:product|ux|ui|ui/ux|graphic|visual|web|interior|industrial|game) designer|ux research|illustrator|animator|art director"), "designer"],
  ["people", "HR and recruiting", B, w("recruit|talent|human resources|hr\\b|people (?:operations|partner)"), "human resources"],
  ["legal", "Legal", B, w("attorney|paralegal|counsel\\b|legal|lawyer"), "legal"],
  ["finance", "Finance and accounting", B, w("accountant|accounting|financ|fp&a|controller|bookkeep|payroll|tax\\b|treasury|actuar|underwrit|loan officer|teller"), "accountant"],
  ["sales", "Sales", B, w("sales|account (?:executive|manager)|business development|revenue|pre-?sales|solutions? (?:engineer|consultant|architect)|partner manager|real estate agent"), "sales"],
  ["support", "Customer support", B, w("customer (?:success|support|service|experience|care)|call center|client (?:success|services)"), "customer support"],
  ["marketing", "Marketing and writing", B, w("marketing|content|seo\\b|social media|communications|copywriter|writer|editor|journalist|brand|public relations"), "marketing"],
  ["product", "Product and projects", B, w("product (?:manager|owner|analyst)|(?:project|program) (?:manager|coordinator|analyst)|scrum|business analyst"), "project manager"],
  ["trades", "Trades and repair", H, w("electrician|mechanic\\b|hvac|welder|plumber|carpenter|maintenance|machinist|technician|installer|construction"), "technician"],
  ["building", "Engineering", H, w("(?:mechanical|electrical|civil|chemical|industrial|manufacturing|aerospace|structural|hardware|process|quality|environmental) engineer|architect\\b"), "mechanical engineer"],
  ["food", "Food, stores and hotels", H, w("cook\\b|chef|server\\b|barista|bartender|cashier|retail|store (?:manager|associate)|housekeep|front desk|hotel|restaurant|baker"), "retail"],
  ["ops", "Office and operations", B, w("operations|office manager|administrative|executive assistant|receptionist|logistics|supply chain|warehouse|driver\\b|dispatcher|data entry|procurement|facilities"), "operations"],
];
/* for a person to pick from, so by name and not by which is tried first */
export const KIND_LABELS = KINDS.map(([k, n]) => [k, n]).sort((a, b) => a[1].localeCompare(b[1]));
export const isKind = (k) => KINDS.some(([x]) => x === k);
export const groupOf = (k) => KINDS.find(([x]) => x === k)?.[2] || "";
export const askFor = (k) => KINDS.find(([x]) => x === k)?.[4] || "";
/* somebody can say it in their own words: "identity and access" or "iam" */
export function kindFrom(said) {
  const s = String(said || "").toLowerCase().replace(/&/g, "and").replace(/\s+/g, " ").trim();
  return s && KINDS.find(([k, n]) => k === s || n.toLowerCase() === s)?.[0] || "";
}

/* The shop at a wildlife park isn't work with animals: some words are the place, not the job */
const PLACE_ONLY = /\b(?:guest|food|catering|retail|cashier|security officer|sales|marketing|accountant|payroll|human resources|construction|custodia\w*|grounds?keeper\w*|housekeeper\w*|shopkeeper\w*|bookkeeper\w*|goalkeeper\w*|membership|ticket\w*|rides?|gift|camp\b|events?|software|engineer\w*|data)\b/i;
const FOR_SURE = /^\W*(?:(?:senior|lead|associate|assistant|seasonal|part[- ]time|full[- ]time|relief)\s+)*(?:zoo ?keeper|animal keeper|keeper|zoologist|aquarist)\b/i;
/* "Account Executive, Security" sells; it doesn't secure anything */
const SELLS = /\b(?:sales|account executive|account manager|business development|marketing|recruit\w*|talent|customer success|customer support|solutions?\s+(?:engineer\w*|architect\w*|consultant\w*)|pre-?sales|technical account|partner manager|channel|revenue|renewals|counsel|accountant|payroll|procurement|facilities|executive assistant)\b/i;
/* guarding a building is a different job from guarding a network */
const GUARD = /\bsecurity (?:officer|guard)\b/i;
export function kindOf(title) {
  const t = String(title || "");
  if (FOR_SURE.test(t)) return "care";
  for (const [k, , g, re] of KINDS) {
    if (g === S && (SELLS.test(t) || (GUARD.test(t) && !/system|information|cyber/i.test(t)))) continue;
    if (k === "care" && PLACE_ONLY.test(t)) continue;
    if (re.test(t)) return k;
  }
  /* the word is there and nothing narrower fit */
  return /\bsecurity\b/i.test(t) && !SELLS.test(t) && !GUARD.test(t) ? "security" : "";
}
