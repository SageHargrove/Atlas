/* Everything the new screens can change, one small function each. They work on
   the data file while its lock is held, so each one is a complete edit: check
   what came in, change it, done. Nothing here reads the clock or the network. */
import career from "./act/career.js";
import fill from "./act/fill.js";
import life from "./act/life.js";
import money from "./act/money.js";
import projects from "./act/projects.js";
import { mineActs } from "./mine.js";
import { mailActs } from "./mail.js";
import { no } from "./act/tools.js";

export const DO = { ...money, ...career, ...projects, ...life, ...fill, ...mailActs, ...mineActs };

/* Run one. Returns a sentence worth showing, or null. */
export function act(d, a, today, extra) {
  const f = a && typeof a === "object" && Object.hasOwn(DO, String(a.type)) ? DO[a.type] : no("Unknown action.");
  return f(d, a, today, extra) || null;
}
