/* What a posting is, read from its title and its words. A mistake here is invisible:
   a job nobody sees looks the same as a job that was never there. Run: npm test */
import { classifyPosting, payFromText } from "../server/jobs.js";
import { parseBoardUrl } from "../server/boardLink.js";
import { kindFrom, kindOf, KINDS } from "../client/rules/kinds.js";

let pass = 0, fail = 0;
const eq = (label, got, want) => {
  if (JSON.stringify(got) === JSON.stringify(want)) { pass++; }
  else { fail++; console.log("  FAIL " + label + ": got " + JSON.stringify(got) + ", wanted " + JSON.stringify(want)); }
};
const c = (title, extra = {}) => classifyPosting({ title, location: "", desc: "", ...extra });

console.log("kept vs dropped:");
/* the sales side of a security company is sales, whatever word comes after the comma */
for (const t of ["Enterprise Sales Executive, Security", "Solutions Engineer, Security (Enterprise)", "Technical Account Manager, Security", "Security Sales Engineer", "Account Executive - Cyber", "Customer Success Manager, Security", "Recruiter, Security Engineering", "Security Marketing Manager", "Solutions Architecture Lead, Security", "Talent Acquisition Partner, Security"])
  eq("not security: " + t, ["Security"].includes(KINDS.find(([k]) => k === c(t)?.family)?.[2]), false);
for (const [t, k] of [["Staff Software Engineer, Payments", "software"], ["Data Scientist", "data"], ["Product Designer", "design"], ["Registered Nurse, ICU", "health"], ["Math Teacher", "teaching"], ["Staff Accountant", "finance"], ["Line Cook", "food"], ["Electrician", "trades"], ["Veterinary Assistant", "care"], ["Paralegal", "legal"], ["Security Engineer", "security"], ["Civil Engineer", "building"], ["Marketing Coordinator", "marketing"]])
  eq("any line of work: " + t, c(t)?.family, k);
eq("a title that says nothing is dropped", c("General Application"), null);
eq("a kind can be said either way", ["design", "Design", "Healthcare", "identity and access", "zz"].map(kindFrom), ["design", "design", "health", "iam", ""]);

console.log("\nthe ladder:");
const lv = (t, extra) => c(t, extra)?.level;
eq("intern", lv("Software Engineering Intern"), "intern");
eq("intern beats a seniority word", lv("Marketing Intern, Senior Platform Team"), "intern");
eq("new grad", lv("Data Analyst: New Grad"), "entry");
eq("junior", lv("Marketing Specialist, Junior"), "entry");
eq("associate", lv("Associate, Clinical Research"), "entry");
/* "Associate Principal" is a senior title that a naive /associate/ match
   promoted straight to entry level */
eq("associate principal is NOT entry", lv("Associate Principal, Data Architect"), "principal");
eq("plain title is mid", lv("Software Engineer"), "mid");
eq("senior", lv("Senior Software Engineer"), "senior");
eq("sr.", lv("Sr. Software Engineer"), "senior");
eq("lead", lv("Marketing Lead"), "lead");
eq("manager is a lead", lv("Manager, Payroll"), "lead");
eq("staff is principal", lv("Staff Platform Engineer"), "principal");
eq("principal", lv("Principal Data Scientist"), "principal");
eq("director", lv("Director, Product Design, Web Designer"), "executive");
eq("head of", lv("Head of Marketing"), "executive");
eq("senior director is executive", lv("Senior Director, Marketing"), "executive");
eq("years fill in when the title says nothing", lv("Software Engineer", { desc: "8+ years of experience" }), "principal");
eq("low years read as entry", lv("Data Analyst", { desc: "1-2 years of experience required" }), "entry");

/* A bare /\d+ years/ was fine against a 700-char snippet and became actively
   wrong once it read whole descriptions: it filed a senior role as entry
   level off the phrase "in the last 2 years" buried in company boilerplate. */
console.log("\nyears must mean required experience:");
const yr = (d) => c("Software Engineer", { _full: d })?.yearsReq;
eq("plain requirement", yr("Requires 5+ years of experience in security"), 5);
eq("a range takes the floor", yr("3-5 years of relevant experience"), 3);
eq("qualifier words between", yr("7+ years of hands-on professional experience"), 7);
eq("reversed phrasing", yr("Experience: 6+ years"), 6);
eq("minimum phrasing", yr("Minimum of 4 years in an operational role"), 4);
eq("company boilerplate is NOT a requirement", yr("Acme has grown enormously in the last 2 years."), null);
eq("a founding date is not a requirement", yr("For 15 years we have served customers"), null);
eq("an absurd figure is rejected", yr("40 years of experience"), null);
eq("nothing stated", yr("We value curiosity."), null);

/* Numbered bands, romans and digits alike. These were read inconsistently:
   roman II landed in senior while arabic 3 and 4 landed in mid, so
   "Software Engineer II" outranked "Data Analyst 4". */
console.log("\nnumbered bands:");
eq("Analyst I is entry", lv("Data Analyst I"), "entry");
eq("Analyst 1 is entry", lv("Data Analyst 1"), "entry");
eq("Level 1 is entry", lv("Data Analyst, Level 1"), "entry");
eq("Tier 1 is entry", lv("Data Analyst Tier 1"), "entry");
eq("Engineer I is entry", lv("Machine Learning Engineer I - Message Safety"), "entry");
eq("Engineer II is MID, not senior", lv("Software Engineer II"), "mid");
eq("Analyst 2 is mid", lv("Data Analyst 2"), "mid");
eq("Data Analyst II is mid", lv("Data Analyst II"), "mid");
eq("Engineer III is senior", lv("Software Engineer III"), "senior");
eq("Analyst 3 is SENIOR, not mid", lv("Data Analyst 3"), "senior");
eq("Analyst 4 is SENIOR, not mid", lv("Data Analyst 4"), "senior");
eq("Engineer V is lead", lv("Software Engineer V"), "lead");
eq("an explicit word beats the number", lv("Senior Data Analyst 1"), "senior");
eq("staff beats the number", lv("Staff Software Engineer II"), "principal");
/* a number that isn't a band must not be read as one */
eq("a product name is not a band", lv("Software Engineer, Auth0"), "mid");
eq("a year is not a band", lv("Data Analyst, 2027 Start"), "mid");

/* Stated vs defaulted. Most postings never state a band, and treating those as
   mid-level makes the entry level look empty. */
console.log("\nstated vs defaulted level:");
const sure = (t, extra) => c(t, extra)?.levelSure;
eq("a band is a statement", sure("Software Engineer II"), true);
eq("a seniority word is a statement", sure("Senior Software Engineer"), true);
eq("an entry word is a statement", sure("Data Analyst: New Grad"), true);
eq("intern is a statement", sure("Marketing Intern"), true);
eq("years in the body are a statement", sure("Software Engineer", { desc: "5+ years of experience required" }), true);
/* "5+ years required" without saying years of WHAT is genuinely ambiguous, and
   guessing there is what misfiled a senior role as entry level */
eq("a bare years figure states nothing", sure("Software Engineer", { desc: "5+ years required" }), false);
eq("a bare title states nothing", sure("Software Engineer"), false);
eq("...and still defaults to mid", lv("Software Engineer"), "mid");

/* Pay-transparency laws put a real range in a large share of postings, but
   always in the LAST paragraph — truncating from the top threw all of them away.
   */
console.log("\npay extraction:");
const pay = (s) => { const p = payFromText(s); return p && p.comp; };
eq("plain range", pay("The salary range for this role is $120,000 - $150,000."), 135000);
eq("K notation", pay("Base salary: $120K–$150K USD"), 135000);
eq("'to' as the separator", pay("Compensation of $95,000 to $115,000 annually"), 105000);
eq("hourly is annualised", pay("Pay range: $45.00 - $55.00 per hour"), 104000);
eq("the widest band wins across geo tiers", pay("Salary: Zone A $100,000 - $110,000; Zone B $90,000 - $140,000"), 115000);
/* things that look like money but are not this job's salary */
eq("equity grant ignored", pay("We raised $50,000,000 - $80,000,000 in Series C"), null);
eq("a single number is not a range", pay("Salary is competitive, around $130,000"), null);
eq("no pay context, no match", pay("Save clients $100,000 - $200,000 per year in licensing"), null);
eq("nothing at all", pay(""), null);

/* When the title says nothing, the body and the pay usually do. Reported as
   inferred, never as stated. */
console.log("\nlevel inference for unlabelled roles:");
const inf = (desc, extra, cat) => {
  const r = classifyPosting({ title: "Software Engineer", location: "", desc: "", _full: desc, ...extra }, cat);
  return r && r.level + "/" + r.levelBasis;
};
/* a years-of-experience figure is a statement, not an inference, so scope has to
   be tested on text that doesn't also state years */
eq("years in the body count as stated", inf("Requires 0-2 years of experience."), "entry/stated");
eq("scope language reads low", inf("No prior experience needed; training provided for recent graduates."), "entry/scope");
eq("mentoring reads high", inf("You will mentor engineers and set the technical strategy for the org."), "lead/scope");
eq("pay reads the band", inf("The salary range for this role is $95,000 - $105,000."), "mid/pay");
eq("low pay reads entry", inf("Base salary $70,000 - $80,000 per year."), "entry/pay");
eq("high pay reads senior", inf("Salary range $150,000 - $175,000 annually."), "senior/pay");
/* the same pay is a senior at one kind of employer and nearly a beginner at another */
eq("a big range reads senior at most places", inf("Salary range $150,000 - $175,000 annually."), "senior/pay");
eq("...and mid at a trading firm", inf("Salary range $150,000 - $175,000 annually.", {}, "quant"), "mid/pay");
eq("nothing to go on stays unknown", inf("We are a great place to work."), "mid/null");
eq("a stated title is never overridden", (() => { const r = c("Senior Software Engineer", { _full: "Base salary $70,000 - $80,000." }); return r.level + "/" + r.levelBasis; })(), "senior/stated");
eq("the full text never reaches the cache", c("Software Engineer", { _full: "x".repeat(50) })._full, undefined);

console.log("\nflags:");
const f = (title, extra) => c(title, extra);
eq("remote from location", f("Software Engineer", { location: "Remote - USA" }).remote, true);
eq("remote from the Ashby flag", f("Software Engineer", { remoteHint: true }).remote, true);
eq("onsite is not remote", f("Software Engineer", { location: "Reston, VA" }).remote, false);
eq("US from a state code", f("Software Engineer", { location: "Austin, TX, US" }).us, true);
eq("US from the word", f("Software Engineer", { location: "United States" }).us, true);
eq("India is not US", f("Software Engineer", { location: "Bengaluru, India" }).us, false);
eq("Ireland is not US", f("Software Engineer", { location: "Dublin, Ireland" }).us, false);
/* being wrong here costs a glance; hiding a real job costs the job */
eq("unknown location is assumed reachable", f("Software Engineer", { location: "" }).us, true);
eq("clearance detected", f("Systems Administrator", { desc: "Requires an active TS/SCI with polygraph" }).clearance, true);
eq("no clearance by default", f("Software Engineer").clearance, false);

/* the narrow kinds are tried before the wide ones they sit inside */
console.log("\nkinds that look alike:");
const fam = (t) => kindOf(t);
for (const [t, k] of [["Identity and Access Management Engineer", "iam"], ["SOC Analyst", "soc"], ["Threat Intelligence Analyst", "soc"], ["Compliance Analyst", "grc"], ["Information System Security Officer", "grc"], ["Cloud Security Engineer", "security"], ["Penetration Tester", "security"], ["Cybersecurity Specialist, Junior", "security"], ["Security Officer, Museum", ""],
  ["Data Engineer", "data"], ["Backend Engineer", "software"], ["Lab Technician", "science"], ["Dental Assistant", "health"], ["Librarian", "teaching"], ["Payroll Specialist", "finance"], ["Bookkeeper", "finance"], ["Housekeeper", "food"], ["Park Ranger", "care"], ["Web Designer", "design"], ["Customer Success Manager", "support"]]) eq(t, fam(t), k);

/* A posting that wants three years of one thing and four of another gates on FOUR. Taking the first match understated every
   multi-requirement posting, which is most of the senior ones. */
console.log("\nyears takes the highest bar:");
eq("two requirements, higher wins",
  yr("3+ year of experience with layout software. 4+ years of experience in print production."), 4);
eq("order doesn't matter",
  yr("8+ years of experience required. Also 2 years of experience with spreadsheets."), 8);
eq("one requirement is unchanged", yr("5+ years of experience in security"), 5);

console.log("\nboard URLs:");
eq("greenhouse", parseBoardUrl("https://boards.greenhouse.io/acme"), { kind: "greenhouse", token: "acme" });
eq("greenhouse job-boards host", parseBoardUrl("https://job-boards.greenhouse.io/birchco/jobs/123"), { kind: "greenhouse", token: "birchco" });
eq("lever with a job id", parseBoardUrl("https://jobs.lever.co/cedar/abc-123"), { kind: "lever", token: "cedar" });
eq("ashby", parseBoardUrl("https://jobs.ashbyhq.com/dune"), { kind: "ashby", token: "dune" });
eq("workday keeps tenant, pod and site", parseBoardUrl("https://iris.wd1.myworkdayjobs.com/en-US/Jobs"),
  { kind: "workday", tenant: "iris", wd: "wd1", site: "Jobs" });
eq("workday on a different pod", parseBoardUrl("https://elm.wd5.myworkdayjobs.com/External"),
  { kind: "workday", tenant: "elm", wd: "wd5", site: "External" });
/* anything that isn't a board Atlas can read must be refused, not guessed at */
for (const u of ["https://www.linkedin.com/jobs/view/123", "https://indeed.com/q-security", "javascript:alert(1)",
                 "file:///etc/passwd", "", "not a url", "https://example.com/careers"])
  eq("rejected: " + JSON.stringify(u).slice(0, 40), parseBoardUrl(u), null);

console.log("\n" + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
