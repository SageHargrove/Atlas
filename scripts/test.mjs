/* Runs every test file and says which ones failed, not only the first. */
import { spawnSync } from "child_process";
import fs from "fs";
const dir = new URL("../test/", import.meta.url), bad = [];
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".test.mjs")).sort()) {
  const r = spawnSync(process.execPath, [new URL(f, dir).pathname], { encoding: "utf8" }), out = r.stdout + r.stderr;
  console.log((r.status ? "FAILED  " : "ok      ") + f + "  " + (/\d+ passed, \d+ failed/.exec(out)?.[0] || ""));
  if (r.status) { bad.push(f); console.log(out.split("\n").filter((l) => /FAIL|Error/.test(l)).slice(0, 12).join("\n") || out.slice(-800)); }
}
console.log(bad.length ? "\n" + bad.length + " failed: " + bad.join(", ") : "\nall passed");
process.exit(bad.length ? 1 : 0);
