/* Odds. The whole value of this number is that it is not flattering, so the
   cases below are the ones that WERE flattering and shouldn't have been.
   Run: npm test */
import { scoreOdds } from "../client/rules/odds.js";

let pass = 0, fail = 0;
const eq = (label, got, want) => {
  if (got === want) { pass++; console.log("  ok   " + label + " -> " + got); }
  else { fail++; console.log("  FAIL " + label + ": got " + got + ", wanted " + want); }
};
const lt = (label, got, ceiling) => {
  if (got < ceiling) { pass++; console.log("  ok   " + label + " -> " + got + " (under " + ceiling + ")"); }
  else { fail++; console.log("  FAIL " + label + ": got " + got + ", wanted under " + ceiling); }
};

/* made up, and trimmed to what the scorer reads */
const RESUME = `Sam Rivers, data analyst
Data Analyst Intern | Example Transit   May 2025 to Aug. 2025
Built weekly dashboards in Tableau. Cleaned survey data with Python and SQL.
Library Assistant | Example City Library   June 2024 to Aug. 2024
Skills: SQL, Python, Tableau, Excel, statistics, A/B testing`;

const base = { myYears: 0.9, myLevel: "entry", resume: RESUME, hasResume: true, hasClearance: false };
const job = (o) => scoreOdds({ cat: "enterprise", level: "mid", family: "data", title: "", desc: "", yearsReq: null, ...o }, base);

console.log("the ones that would flatter:");
/* the words match, and the job is a different one */
const builder = job({ family: "software", title: "Backend Engineer, Analytics", desc: "Python and SQL. Distributed systems, observable and scalable services, algorithms. Most of it is written in Go. On-call rotation." });
lt("building the software behind the data is a different job", builder, 30);
const years = job({ cat: "consulting", title: "Analytics Consultant", yearsReq: 4, desc: "SQL, Tableau, statistics. 4+ years of experience in consulting." });
lt("four years asked for against one is a long shot", years, 30);
lt("a trading firm's beginner job stays a long shot", job({ cat: "quant", level: "entry", title: "Data Analyst: New Grad", desc: "Python, statistics, SQL" }), 25);

console.log("\nthe one within reach:");
const near = job({ level: "entry", title: "Data Analyst I", desc: "SQL, Python, Tableau, Excel, statistics" });
eq("beats both", near > builder && near > years, true);

console.log("\nthe pieces, one at a time:");
const plain = job({ title: "Data Analyst", desc: "sql python tableau excel statistics" });
lt("building costs", job({ family: "software", title: "Software Engineer, Platform", desc: "distributed systems, scalable services, Go, algorithms" }), plain);
lt("missing years cost", job({ title: "Data Analyst", yearsReq: 5, desc: "sql python tableau excel statistics" }), plain);
eq("no resume, no number", scoreOdds({ cat: "enterprise", level: "entry", family: "data", title: "Data Analyst I", desc: "", yearsReq: null }, { ...base, hasResume: false }), null);

console.log("\n" + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
