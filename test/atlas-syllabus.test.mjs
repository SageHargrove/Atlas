/* A syllabus: the words out of the file, and the days out of the words. The
   courses are invented; the ways of writing them down are not.
   Run: npm test */
import fs from "fs";
import { act } from "../server/atlas/act.js";
import { calendarView, plans } from "../server/atlas/calendar.js";
import { docxWords, docWords, fileWords } from "../client/rules/docText.js";
import { readSyllabus } from "../client/rules/syllabus.js";

let pass = 0, fail = 0;
const eq = (label, got, want) => { const a = JSON.stringify(got), b = JSON.stringify(want); if (a === b) { pass++; console.log("  ok   " + label); } else { fail++; console.log("  FAIL " + label + ": got " + String(a).slice(0, 700) + ", wanted " + String(b).slice(0, 700)); } };
const file = (n) => new Uint8Array(fs.readFileSync(new URL("./fixtures/" + n, import.meta.url))), rows = (r) => r.items.map((x) => [x.on.slice(5), x.kind, x.t]);

console.log("the words");
const old = docWords(file("calendar.doc")), now = await fileWords(file("calendar.docx").buffer.slice(0));
eq("an old Word file keeps its columns", old.split("\n").filter((l) => l.startsWith("Week")), ["Week\tReading\tAssignments Due\tEvents", "Week 1, Aug. 24-28\tHomework habits\t\t", "Week 2, Aug. 31-Sep. 4\tAtoms\tQuiz 1\t", "Week 3, Sep. 8-11\tBonds\tLab report 1 ; Midterm W, Sep. 9\tLabor Day Sep. 7"]);
eq("a new one says the same", now.split("\n").filter((l) => l.startsWith("Week")), old.split("\n").filter((l) => l.startsWith("Week")));
eq("marks and breaks in the XML", docxWords("<w:p><w:r><w:t>Tom &amp; Jo&#8217;s</w:t></w:r><w:r><w:br/><w:t>two</w:t></w:r></w:p><w:p><w:del><w:r><w:t>gone</w:t></w:r></w:del></w:p>"), "Tom & Jo’s\ntwo");
for (const [n, b] of [["half a file", file("calendar.doc").slice(0, 3000)], ["zeros", new Uint8Array(4000)], ["a broken zip", file("calendar.docx").slice(0, 900)]]) { let said = ""; try { said = await fileWords(b.buffer.slice(0)); } catch (e) { said = e.message; } eq(n + " is refused in words", /couldn't be read|Use a PDF/.test(said) || said.slice(0, 80), true); }

console.log("the days");
{
  const r = readSyllabus(old, "2026-08-20");
  eq("weeks, and a day inside one", [r.course, rows(r)], ["CHEM 1010", [["09-04", "due", "Quiz 1"], ["09-07", "off", "Labor Day"], ["09-09", "exam", "Midterm"], ["09-11", "due", "Lab report 1"]]]);
  eq("what only says a week is marked", r.items.map((x) => !!x.week), [true, false, false, true]);
  eq("the class, without Labor Day", [r.meets.days, r.meets.at, r.meets.where, r.meets.skip], [[1, 3, 5], "09:00", "Hall 120", ["2026-09-07"]]);
}
{
  const t = "ASTR 1050 Stars, Winter 2026-27\nLecture: MW 10:00 am - 11:15 am, Dome 2\nOffice hours: F 1pm-3pm\nThe last day to withdraw with a \"W\"\nis Wednesday, January 27, 2027.\nDec 7 Intro\nDec 9 Light in a test tube\nDec 14 Lenses\nDec 16 Mirrors\nJan 4 Planets\nJan 6 Rings\nJan 11 Exam I\nJan 13 Moons\nJan 18 Tides\nJan 20 Exam II\nJan 22 Observation log due", r = readSyllabus(t, "2026-12-28");
  eq("a list of days, across New Year", [r.course, rows(r), r.gone], ["ASTR 1050", [["01-11", "exam", "Exam I"], ["01-20", "exam", "Exam II"], ["01-22", "due", "Observation log due"], ["01-27", "due", "Last day to drop"]], 1]);
  eq("an exam is at class time, and the days nobody listed are off", [r.items[0].at, r.meets.skip, r.meets.until], ["10:00", ["2026-12-21", "2026-12-23", "2026-12-28", "2026-12-30"], "2027-01-20"]);
}
eq("the wrong day of the week is pointed out", readSyllabus("Fall 2026\nWeek 14, Dec. 7-11\tReview\tFinal Exam M, Dec. 9", "2026-10-01").items[0].note, "It says Monday, but that date is a Wednesday");
{
  const r = readSyllabus("ENGL 200 - Spring 2027\nMon/Wed 11:00-12:15pm Smith 4\n1/20 Essay 1 due\n2/8 No class\n2/10 Quiz 2\n3/1-3/5 Spring Break\nMidterm: Wednesday, March 10\nThe final paper is due on April 28, 2027.\nGrades for seniors are due May 3.", "2027-01-10");
  eq("slashes, sentences, and somebody else's deadline", rows(r), [["01-20", "due", "Essay 1 due"], ["02-08", "off", "No class"], ["02-10", "due", "Quiz 2"], ["03-01", "off", "Spring Break"], ["03-10", "exam", "Midterm"], ["04-28", "due", "The final paper"]]);
  eq("eleven to twelve fifteen is not at night", [r.meets.days, r.meets.at, r.meets.end], [[1, 3], "11:00", "12:15"]);
}
eq("nothing in it", readSyllabus("Bring a calculator. Chapters 3-4. Phone 555-0100. Grade 88 and above.", "2027-01-01"), { course: "", meets: null, items: [], gone: 0 });

console.log("on the calendar");
{
  const d = { events: [{ id: "x", title: "Dentist", date: "2027-01-08" }] }, T = "2026-12-28", l = [{ t: "ASTR 1050", on: "2026-12-07", at: "10:00", unit: "week", days: [1, 3], until: "2027-01-20" }, { t: "ASTR 1050: Exam I", on: "2027-01-11", at: "10:00", due: true }];
  eq("a class goes on in one go", [act(d, { type: "course", n: "ASTR 1050", skip: ["2026-12-28", "2026-12-30"], l }, T), calendarView(d, T).courses.map(({ n, k }) => ({ n, k })), plans(d, T, "2027-01-11", T).map((e) => e.on.slice(5) + " " + e.t)], ["Added ASTR 1050", [{ n: "ASTR 1050", k: 2 }], ["01-04 ASTR 1050", "01-06 ASTR 1050", "01-08 Dentist", "01-11 ASTR 1050: Exam I", "01-11 ASTR 1050"]]);
  act(d, { type: "course", n: "ASTR 1050", l: [{ ...l[1], on: "2027-01-13" }] }, T); eq("a newer syllabus replaces it", d.events.map((e) => [e.title, e.date]), [["Dentist", "2027-01-08"], ["ASTR 1050: Exam I", "2027-01-13"]]);
  act(d, { type: "dropCourse", n: "ASTR 1050" }, T); eq("and dropping the class takes all of it", d.events.map((e) => e.title), ["Dentist"]);
}
console.log("\n" + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
