/* The script that lives in your own Google account. It can read mail and nothing
   else, looks for job news once an hour, and can only send it to one address:
   your Atlas. Two files, because the second is where Google keeps what a script
   is allowed to do. Written for Google's editor, so it is plain old JavaScript. */
export const manifest = (host) => JSON.stringify({
  timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  dependencies: { enabledAdvancedServices: [{ userSymbol: "Gmail", serviceId: "gmail", version: "v1" }] },
  exceptionLogging: "STACKDRIVER",
  runtimeVersion: "V8",
  oauthScopes: ["https://www.googleapis.com/auth/gmail.readonly", "https://www.googleapis.com/auth/script.external_request", "https://www.googleapis.com/auth/script.scriptapp"],
  urlFetchWhitelist: [host + "/api/atlas/"],
}, null, 2);

export const script = (host, key) => `// Sends job emails to Atlas. Run "start" once. To stop, delete this project.
var ATLAS = ${JSON.stringify(host + "/api/atlas/mail")};
var KEY = ${JSON.stringify(key)};
var FIND = '-in:sent -in:drafts (subject:(application OR applying OR applied OR interview OR assessment OR offer OR candidacy OR recruiter) OR "your application" OR "thank you for applying" OR "phone screen" OR "other candidates")';

function start() {
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("check").timeBased().everyHours(1).create();
  look("newer_than:45d", 200);
}
function check() { look("newer_than:2d", 60); }

function look(age, most) {
  var props = PropertiesService.getScriptProperties(), seen = (props.getProperty("seen") || "").split(",");
  var found = (Gmail.Users.Messages.list("me", { q: age + " " + FIND, maxResults: most }).messages || []).filter(function (m) { return seen.indexOf(m.id) < 0; });
  var changed = 0;
  for (var i = 0; i < found.length || i === 0; i += 25) {
    var some = found.slice(i, i + 25), day = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd");
    var res = UrlFetchApp.fetch(ATLAS, { method: "post", contentType: "application/json", headers: { Authorization: "Bearer " + KEY }, payload: JSON.stringify({ day: day, l: some.map(one) }), muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) throw new Error("Atlas said: " + res.getContentText().slice(0, 200));
    changed += JSON.parse(res.getContentText()).changed;
    seen = seen.concat(some.map(function (m) { return m.id; })).slice(-400);
    props.setProperty("seen", seen.join(","));
  }
  console.log("Read " + found.length + " emails, " + changed + " changed something in Atlas");
}
function one(m) {
  var x = Gmail.Users.Messages.get("me", m.id, { format: "full" }), h = {};
  x.payload.headers.forEach(function (p) { h[p.name.toLowerCase()] = p.value; });
  var text = words(x.payload, "text/plain") || words(x.payload, "text/html").replace(/<(style|script)[\\s\\S]*?<\\/\\1>/gi, " ").replace(/<br[^>]*>|<\\/(p|div|tr|li|h\\d)>/gi, "\\n").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&rsquo;/g, "'") || x.snippet || "";
  return { id: m.id, from: h.from || "", subject: h.subject || "", text: text.slice(0, 6000), on: Utilities.formatDate(new Date(Number(x.internalDate)), Session.getScriptTimeZone(), "yyyy-MM-dd") };
}
function words(p, type) {
  if (p.mimeType === type && p.body && p.body.data) {
    var d = p.body.data;
    return Utilities.newBlob(typeof d === "string" ? Utilities.base64DecodeWebSafe(d) : d).getDataAsString();
  }
  for (var i = 0; i < (p.parts || []).length; i++) { var t = words(p.parts[i], type); if (t) return t; }
  return "";
}
`;
