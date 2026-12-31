/* Keeps a person out of the repo. Atlas is public and its data is not, so nothing
   that is true about whoever runs it belongs in a file, a test, a comment, a
   picture or a commit message.

     npm run private            every file as it is now
     npm run private -- --staged    what is about to be committed (the commit hook)
     npm run private -- --history   every commit there is

   Two lists. The first is below: shapes that are private whoever you are. The
   second is yours: .private-words, one word or /pattern/ to a line, which stays on
   your computer because git ignores it. Your name, school, employers, town, car. */
import { execFileSync } from "child_process";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const SAFE_MAIL = /@(?:[\w-]+\.)*(?:example|test|invalid|localhost)(?:\.(?:com|org|net))?$|noreply|no-reply|@(?:indeed|linkedin|greenhouse|ashbyhq|myworkday|hackerrankforwork)\.(?:com|io)$/i;
const SHAPES = [
  ["an email address", /[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}/gi, (m) => !SAFE_MAIL.test(m) && !/\.(?:js|mjs|css|png|jpg|webp|service)$/i.test(m)],
  ["a phone number", /(?<![\d.,:-])\(?\d{3}\)?[-. ]\d{3}[-. ]\d{4}(?![\d.,-])/g, (m) => !/555/.test(m) && !/^866.579.7172$/.test(m)],
  ["a phone number", /(?<![\d.,:/-])[2-9]\d{2}-\d{4}(?![\d.,-])/g, (m) => !/^555/.test(m)],
  ["a social security number", /(?<![\d-])\d{3}-\d{2}-\d{4}(?![\d-])/g],
  ["a private key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/g],
  ["an access token", /\b(?:sk-ant-[\w-]{20,}|gh[pousr]_\w{30,}|github_pat_\w{40,}|AKIA[0-9A-Z]{16}|xox[abp]-[\w-]{20,})/g],
  ["an Atlas key", /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.[\w-]{43}/g],
  ["a server's address", /(?<![\d.])(?!0\.|10\.|127\.|169\.254\.|192\.168\.|255\.)(?:\d{1,3}\.){3}\d{1,3}(?![\d.])/g, (m) => m.split(".").every((n) => +n < 256) && !/^(?:1\.1\.1\.1|8\.8\.8\.8)$/.test(m)],
  ["a line from a bank", /(?:\b(?:web|ppd) id:? ?\d{6,}|\btransaction ?#:? ?\d{6,}|(?:ending (?:in )?|x{2,}|\.{3})\d{4}\b)/gi, (m) => /[1-9]/.test(m.replace(/^\D+/, "")) && !/0{3}\d?$/.test(m)],
  ["a home folder", /(?<![\w.])(?:\/Users\/|\/home\/|C:\\Users\\)(?!ubuntu\b|you\b|user\b|<|\$)[\w.-]+/g],
];
/* files that are somebody's, whatever is in them */
const FILES = /(?:^|\/)(?:\.env(?!\.example$)[\w.]*|\.private-words|users\.json|data-[\w-]+\.json|boards\.json|jobs-cache\.json|resume[-_ ].*|.*\.(?:pem|key|ics|csv|xlsx?|pages))$/i;
const PAPER = /\.(?:pdf|docx?|odt|rtf)$/i, PICTURE = /\.(?:png|jpe?g|webp|gif|heic)$/i, FIXED = /^(?:test\/fixtures\/calendar\.docx?|client\/public\/)/;

export function wordsFrom(text) {
  return String(text).split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#")).map((l) => {
    const m = /^\/(.*)\/(i?)$/.exec(l);
    return m ? new RegExp(m[1], "g" + m[2]) : new RegExp("(?<![A-Za-z0-9])" + l.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+") + "(?![A-Za-z0-9])", "gi");
  });
}
/* what is wrong with one text. A private word is never printed: the log is public too, some places */
export function lookIn(text, words = []) {
  const out = [];
  String(text).split("\n").forEach((l, i) => {
    for (const [what, re, really] of SHAPES) for (const m of l.matchAll(re)) if (!really || really(m[0])) out.push([i + 1, what]);
    for (const re of words) if (l.search(re) >= 0) out.push([i + 1, "one of your private words"]);
  });
  return out;
}
export const badFile = (f) => (FILES.test(f) ? "a file that holds personal data" : PAPER.test(f) && !FIXED.test(f) ? "a document" : "");

const git = (...a) => execFileSync("git", a, { maxBuffer: 1 << 30 });
function run(how) {
  const root = git("rev-parse", "--show-toplevel").toString().trim(), mine = path.join(root, ".private-words"), words = fs.existsSync(mine) ? wordsFrom(fs.readFileSync(mine, "utf8")) : [];
  const bad = [], look = [], text = (b) => !b.subarray(0, 8000).includes(0);
  const one = (name, body) => {
    const f = name.replace(/^[0-9a-f]{7,}:/, ""), why = badFile(f);
    if (why) bad.push(`${name}: ${why}`);
    if (body && text(body)) for (const [n, what] of lookIn(body.toString("utf8"), /^(?:package-lock\.json|client\/package-lock\.json)$/.test(f) ? [] : words)) bad.push(`${name}:${n}: ${what}`);
  };
  if (how === "--message") for (const [, what] of lookIn(fs.readFileSync(process.argv[3], "utf8").replace(/^#.*$/gm, ""), words)) bad.push("the commit message: " + what);
  else if (how === "--history") {
    const seen = new Set();
    for (const l of git("rev-list", "--objects", "--all").toString().split("\n")) { const [id, ...n] = l.split(" "), f = n.join(" "); if (!f || seen.has(id) || PICTURE.test(f)) continue; seen.add(id); if (git("cat-file", "-t", id).toString().trim() === "blob") one(id.slice(0, 8) + ":" + f, git("cat-file", "blob", id)); }
    for (const [i, what] of lookIn(git("log", "--all", "--format=%B").toString(), words)) bad.push(`commit messages, line ${i}: ${what}`);
    for (const who of new Set(git("log", "--all", "--format=%ae%n%ce").toString().split("\n").filter(Boolean))) if (!/noreply\.github\.com$|@example\.com$/.test(who)) bad.push("commits show an email address. Use the noreply one from GitHub's email settings");
  } else {
    const l = git(...(how === "--staged" ? ["diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z"] : ["ls-files", "-z"])).toString().split("\0").filter(Boolean);
    for (const f of l) { if (how === "--staged" && PICTURE.test(f)) look.push(f); one(f, how === "--staged" ? git("show", ":" + f) : fs.existsSync(path.join(root, f)) ? fs.readFileSync(path.join(root, f)) : null); }
    const mail = how === "--staged" ? git("var", "GIT_AUTHOR_IDENT").toString() : "";
    if (mail && !/noreply\.github\.com>|@example\.com>/.test(mail)) bad.push("this commit would show your email address. Use the noreply one from GitHub's email settings");
  }
  if (!words.length) console.log("No .private-words file, so only the general shapes were checked. Make one with your name, school, employers and town.");
  if (look.length) console.log("Pictures can't be read here. Look at these yourself first:\n  " + look.join("\n  "));
  if (bad.length) { console.error("Stopped. This looks personal:\n  " + [...new Set(bad)].slice(0, 60).join("\n  ") + (bad.length > 60 ? `\n  and ${bad.length - 60} more` : "")); process.exit(1); }
  console.log("Nothing personal found.");
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(process.argv[2] || "");
