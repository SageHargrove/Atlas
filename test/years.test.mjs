/* Years of experience read off a resume's own date ranges. This decides whether
   a "3+ years" posting is a real option or a waste of an afternoon, so getting
   it wrong is expensive in both directions. Run: npm test */
import { yearsFromResume } from "../client/rules/careerData.js";

let pass = 0, fail = 0;
const eq = (label, got, want) => {
  if (JSON.stringify(got) === JSON.stringify(want)) { pass++; console.log("  ok   " + label + " -> " + got); }
  else { fail++; console.log("  FAIL " + label + ": got " + got + ", wanted " + want); }
};

console.log("counting professional experience:");
eq("nothing at all", yearsFromResume(""), 0);
eq("one four-month internship", yearsFromResume("Kitchen Assistant | Example Cafe   Mar. 2023 – June 2023"), 0.3);
/* three summers is not three years */
eq("three summers is not three years", yearsFromResume(
  "Camp A  May 2019 – Aug. 2019\nCamp B  May 2020 – Aug. 2020\nCamp C  May 2021 – Aug. 2021"), 0.8);
eq("a full year reads as one", yearsFromResume("Analyst  Jan. 2024 – Jan. 2025"), 1);
eq("two full years", yearsFromResume("Engineer  Jun. 2022 – Jun. 2024"), 2);

/* made up: three short jobs, one of them during school */
console.log("\na whole resume:");
const WHOLE = `Museum Guide | Example Museum   Feb. 2021 – June 2021
Swim Instructor | Example Pool   July 2021 – Sept. 2021
Library Page | Example Library   Oct. 2021 – Jan. 2022
Example College, B.A. History   Sept. 2019 – May 2023`;
const real = yearsFromResume(WHOLE);
eq("reads under a year of professional time", real > 0 && real < 1.2, true);
/* the degree is four years and must never be counted as work */
eq("the degree span is excluded", real < 3, true);

console.log("\nedges:");
eq("overlapping stints are not additive", yearsFromResume(
  "Role A  Jan. 2024 – Dec. 2024\nRole B  Mar. 2024 – Sep. 2024"), 0.9);
eq("adjacent stints do add up", yearsFromResume(
  "Role A  Jan. 2023 – Jan. 2024\nRole B  Feb. 2024 – Feb. 2025"), 2);
eq("'present' counts to today", yearsFromResume("Engineer  Jan. 2026 – Present") > 0, true);
eq("a bare year with no range is ignored", yearsFromResume("Certified in 2024"), 0);
eq("a backwards range is ignored", yearsFromResume("Role  Jan. 2025 – Jan. 2024"), 0);

console.log("\n" + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
