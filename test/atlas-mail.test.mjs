/* Job mail: what it means, whose it is, and what it is allowed to do. Every
   company and person in here is made up.
   Run: npm test */
import { read, take, mailActs, mailAsks, mailView, when } from "../server/atlas/mail.js";

let pass = 0, fail = 0;
const eq = (label, got, want) => { const a = JSON.stringify(got), b = JSON.stringify(want); if (a === b) { pass++; console.log("  ok   " + label); } else { fail++; console.log("  FAIL " + label + ": got " + String(a).slice(0, 400) + ", wanted " + b); } };
const ON = "2026-12-28", k = (from, subject, text) => { const m = read({ from, subject, text, on: ON }); return m ? [m.k, m.co, m.role] : null; };

console.log("what it says");
const MAILS = [
  ["got", "Acme", "UX Designer", "Acme Careers <no-reply@greenhouse.io>", "Thank you for applying to Acme", "Hi Sam,\n\nThank you for applying to the UX Designer position at Acme. We received your application and our team is reviewing it. If your qualifications match our needs, we will contact you to schedule an interview.\n\nIf you are not selected for this position, keep an eye on our jobs page.\n\nAcme Recruiting"],
  ["got", "Northwind Bank", "Product Designer I", "Workday <northwind@myworkday.com>", "Your application has been received", "Dear Sam,\nThank you for your interest in Northwind Bank. We have received your application for the Product Designer I (R-10442) position. Should your background be a match, a recruiter will reach out."],
  ["got", "Bluebird Health", "", "LinkedIn <jobs-noreply@linkedin.com>", "Sam, your application was sent to Bluebird Health", "Your application was sent to Bluebird Health\nWeb Designer\nBluebird Health, Denver, CO"],
  ["got", "Harbor Logistics", "Web Designer", "Harbor Logistics Talent Acquisition <talent@harborlogistics.example>", "Application Received: Web Designer", "Thanks for applying! We got your application for the Web Designer role. Our process: 1. Application review 2. Phone screen 3. Interview. If selected, you will complete an online assessment."],
  ["no", "Acme", "UX Designer", "Acme Recruiting <no-reply@acme.example>", "Update on your application to Acme", "Hi Sam,\nThank you for your interest in the UX Designer role at Acme. After careful consideration, we have decided to move forward with other candidates whose experience more closely matches our needs. We encourage you to apply again. If you have time, take our survey."],
  ["no", "Pinecrest Goods", "", "Pinecrest Goods Careers <careers@pinecrest.example>", "Your application", "Unfortunately, we will not be moving forward with your application at this time. We wish you the best."],
  ["no", "Kite Software", "Associate Web Designer", "Kite Software <no-reply@ashbyhq.com>", "Kite Software: Associate Web Designer", "Thanks for applying for the Associate Web Designer position at Kite Software. The position has been filled. We appreciate the time you took to interview with us."],
  ["no", "Granite Mutual", "", "Granite Mutual <jobs@granite.example>", "Regarding your candidacy", "We regret to inform you that you were not selected for an interview."],
  ["talk", "Acme", "", "Dana Reyes <dana.reyes@acme.example>", "Interview with Acme", "Hi Sam, we'd like to schedule an interview with you for the design team. Please pick a time that works: https://calendly.com/dana/30min"],
  ["talk", "Acme", "", "Dana Reyes <dana.reyes@acme.example>", "Quick call about your application to Acme", "Hi Sam, I'm a recruiter at Acme and would like to chat about your application. What times work for you this week?"],
  ["talk", "Northwind Bank", "", "Northwind Bank <hr@northwind.example>", "Interview confirmed", "Your interview with Northwind Bank is confirmed for Tuesday, January 5, 2027 at 2:00 PM EST. If you need to reschedule, reply to this email."],
  ["test", "Harbor Logistics", "", "HackerRank <support@hackerrankforwork.com>", "Your assessment invitation from Harbor Logistics", "Harbor Logistics has invited you to complete a coding challenge. Please complete the assessment by January 4, 2027."],
  ["test", "Tall Fern", "", "Tall Fern Recruiting <hr@tallfern.example>", "Next steps with Tall Fern", "Thank you for applying! The next step is a skills assessment. Please complete it within 5 days using the link below."],
  ["offer", "Acme", "", "Acme HR <hr@acme.example>", "Your offer from Acme", "Hi Sam, we are pleased to extend an offer for the position. Your offer letter is attached."],
  [null, 0, 0, "Indeed <alert@indeed.com>", "12 new jobs for UX designer in Chicago", "Thank you for applying to jobs with us. New jobs: ..."],
  [null, 0, 0, "LinkedIn Job Alerts <jobalerts-noreply@linkedin.com>", "Job alert: Web Designer", "Acme is hiring. Schedule an interview today!"],
  [null, 0, 0, "Prof. Lane <lane@school.example>", "Project meeting", "Class is cancelled. The assignment is due Friday."],
  [null, 0, 0, "Workday <acme@myworkday.com>", "Verify your candidate account", "Use this verification code to finish your application."],
  [null, 0, 0, "Campus Careers <careers@school.example>", "Career fair next week", "Interview prep, resume help, and employers looking for interns."],
  [null, 0, 0, "Store <hi@shop.example>", "A special offer for you", "Take 20% off. We are excited to offer free shipping."],
];
for (const [kind, co, role, ...m] of MAILS) { const g = k(...m); eq(`${m[1].slice(0, 50)} (${m[0].split(" <")[0]})`, kind ? g && [g[0], g[1], ...(role ? [g[2]] : [])] : g, kind ? [kind, co, ...(role ? [role] : [])] : null); }

console.log("when it is");
eq("a day and an hour", when("Tuesday, January 5, 2027 at 2:00 PM EST", ON), { on: "2027-01-05", at: "14:00" });
eq("no year means the next one", when("on Jan 5th at 9am", ON), { on: "2027-01-05", at: "09:00" });
eq("a day with slashes", when("by 1/8 please", ON), { on: "2027-01-08", at: "" });
eq("within five business days", when("within five business days", ON), { on: "2027-01-02", at: "" });
eq("a day that has gone by, or is far off, is not a plan", [when("founded June 3, 2011", ON), when("the August 14 conference", ON)], [null, null]);

console.log("what it does");
const app = (id, company, role, status, more = {}) => ({ id, company, role, status, dateApplied: status === "Target" ? "" : "2026-12-10", nextDate: "", nextNote: "", city: "", ...more });
const start = () => ({ career: { apps: [app("a", "Acme, Inc.", "UX Designer", "Applied"), app("n1", "Northwind Bank", "Product Designer I", "Applied"), app("n2", "Northwind Bank", "Fraud Analyst", "Applied"), app("t", "Granite Mutual", "target role", "Target"), app("p", "Pinecrest Goods", "Graphic Designer", "Interviewing", { nextDate: "2027-01-02", nextNote: "Panel" })], settings: {} } });
const mail = (id, i, on = ON) => ({ id: "msg-" + id, on, from: MAILS[i][3], subject: MAILS[i][4], text: MAILS[i][5] }), of = (d, id) => { const x = d.career.apps.find((y) => y.id === id); return [x.status, !!x.talking, x.nextDate, x.nextNote]; };
{
  const d = start(); eq("turned down by the one Acme there is", [take(d, [mail(1, 4)], ON), of(d, "a")[0]], [1, "Rejected"]);
  eq("the same message again does nothing", take(d, [mail(1, 4)], ON), 0);
  mailActs.mailBack(d, { id: "msg-1" }); eq("and it can be taken back", [of(d, "a")[0], mailView(d).log[0].undone], ["Applied", true]);
}
{
  const d = start(); take(d, [mail(1, 10)], ON);
  eq("two jobs at one company: it asks which", [of(d, "n1")[0], mailAsks(d)[0].q, mailAsks(d)[0].o.map((o) => o.t)], ["Applied", "Which Northwind Bank job is this about?", ["Product Designer I", "Fraud Analyst", "Neither"]]);
  mailActs.mailAnswer(d, mailAsks(d)[0].o[1].do, ON); eq("and does it to the one you say, day and hour included", [of(d, "n2"), of(d, "n1")[0], mailAsks(d).length], [["Interviewing", false, "2027-01-05", "Interview at 2 pm"], "Applied", 0]);
}
{
  const d = start(); take(d, [mail(1, 1)], ON); eq("a receipt that names the job changes nothing you already had", [of(d, "n1")[0], d.career.apps.length], ["Applied", 5]);
  take(d, [mail(2, 3, "2026-12-20")], ON); const x = d.career.apps.at(-1); eq("a receipt for one you never wrote down adds it, on the day it was sent", [x.company, x.role, x.status, x.dateApplied], ["Harbor Logistics", "Web Designer", "Applied", "2026-12-20"]);
  take(d, [mail(3, 11)], ON); eq("then the test they sent", [x.talking, x.nextDate, x.nextNote], [true, "2027-01-04", "Assessment due"]);
  take(d, [mail(4, 7)], ON); eq("a no from somebody you never applied to is not yours", d.career.apps.find((y) => y.id === "t").status, "Rejected");
}
{
  const d = start(); take(d, [mail(1, 9)], ON); eq("a recruiter who wants to talk", of(d, "a"), ["Applied", true, ON, "Pick a time to talk"]);
  take(d, [mail(2, 13)], ON); eq("an offer is too good to assume", [of(d, "a")[0], mailAsks(d)[0].q], ["Applied", "Did Acme, Inc. make you an offer?"]);
  mailActs.mailAnswer(d, mailAsks(d)[0].o[0].do, ON); eq("until you say so", of(d, "a")[0], "Offer");
  take(d, [mail(3, 0)], ON); eq("and nothing ever goes backwards", of(d, "a")[0], "Offer");
}
{
  const d = start(); take(d, [{ ...mail(1, 8), on: "2026-12-12" }], ON); eq("asking for a time weeks ago is not news", of(d, "a"), ["Interviewing", false, "", ""]);
  d.career.apps[4].dateApplied = "2026-12-27"; take(d, [mail(2, 5, "2026-12-15")], ON); eq("an old no isn't about the one you sent after it", of(d, "p")[0], "Interviewing");
  const junk = [null, 5, {}, { id: "x" }, { id: "../../etc", subject: "Your offer from Acme" }, { id: "good-id-1", on: "never", from: 7, subject: null, text: { a: 1 } }]; eq("nonsense is passed over", take(d, junk, ON), 0);
  eq("none of the words of a message are kept", /careful consideration|calendly|pick a time that works/i.test(JSON.stringify(d.mail)), false);
}
console.log("\n" + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
