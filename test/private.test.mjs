/* The guard that keeps a person out of the repo. Run: npm test */
import { badFile, lookIn, wordsFrom } from "../scripts/private-check.mjs";

let pass = 0, fail = 0;
const eq = (label, got, want) => { const a = JSON.stringify(got), b = JSON.stringify(want); if (a === b) { pass++; console.log("  ok   " + label); } else { fail++; console.log("  FAIL " + label + ": got " + a + ", wanted " + b); } };
const at = "@", what = (t, w) => lookIn(t, w).map((x) => x[1]);
eq("mail, phone, server, home folder", what(["dana.reyes" + at + "school.edu", "call 202-867" + "-5309", "http://203.0.113" + ".9:3000", "/Users" + "/dana/code"].join("\n")), ["an email address", "a phone number", "a server's address", "a home folder"]);
eq("keys", what(["sk-ant-" + "a".repeat(30), "ghp_" + "b".repeat(36), "-----BEGIN " + "PRIVATE KEY-----"].join("\n")), ["an access token", "an access token", "a private key"]);
eq("made-up and public ones are fine", what("sam@example.com jobs@zephyr.example 127.0.0.1 0.0.0.0 800-555-0199 /home/ubuntu/app https://script.google.com/home/projects v1.2.3"), []);
const w = wordsFrom("# mine\nDana Reyes\nABC\n/north(field|gate)/i\n");
eq("your own words, whole ones only", [what("written by dana  reyes", w).length, what("abc, abcd and dabc", w).length, what("Northgate High", w).length, what("nothing here", w).length], [1, 1, 1, 0]);
eq("where, but never the word itself", lookIn("one\nDana Reyes", w), [[2, "one of your private words"]]);
eq("files that are somebody's", ["server/data-12.json", ".env", ".env.example", "resume_final.pdf", "notes/plan.docx", "test/fixtures/calendar.docx", "server/atlas/view.js", ".private-words"].map((f) => !!badFile(f)), [true, true, false, true, true, false, false, true]);
console.log("\n" + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
