/* Small things every request goes through, kept apart so they can be tested.
   Anybody can reach the sign-in pages, so nothing here trusts what it is given. */
import crypto from "crypto";
import { createRequire } from "module";

/* A word somebody sent, whatever they really sent. String() itself throws on an
   object made to break it, and that used to be enough to stop the server. */
export const word = (v, max = 200) => (typeof v === "string" ? v : typeof v === "number" || typeof v === "boolean" ? String(v) : "").slice(0, max);

/* Express 4 doesn't notice when an async handler fails: the error goes nowhere and
   Node stops the whole server for it. This hands it to the error page instead, for
   every route there is and every one added later. */
export function catchAll() {
  const Layer = createRequire(import.meta.url)("express/lib/router/layer.js");
  Layer.prototype.handle_request = function (req, res, next) {
    const fn = this.handle;
    if (fn.length > 3) return next();
    try { const r = fn(req, res, next); if (r && typeof r.catch === "function") r.catch((e) => (res.headersSent ? res.destroy() : next(e || new Error("failed")))); } catch (e) { next(e); }
  };
}

/* Notifications go to an address the browser hands over, so a made-up one could
   point the server at something inside its own network. Only the companies that
   really run push get asked. */
const PUSH = ["fcm.googleapis.com", "android.googleapis.com", "updates.push.services.mozilla.com", "push.services.mozilla.com", "notify.windows.com", "push.apple.com"];
export function pushHost(url) {
  let u; try { u = new URL(word(url, 1000)); } catch { return false; }
  return u.protocol === "https:" && !u.username && !u.port && PUSH.some((h) => u.hostname === h || u.hostname.endsWith("." + h));
}

/* one line of a log stays one line */
export const flat = (v, max) => word(v, 5000).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, " ").slice(0, max);

/* A name nobody has gets an answer that looks like one somebody has, and the same
   one every time, so asking about names doesn't tell you who is here. */
export const decoy = (secret, name) => [{ id: crypto.createHmac("sha256", secret).update("nobody:" + name).digest("base64url"), transports: ["internal", "hybrid"] }];

/* Sign-in sessions: who, when the cookie was made, which round of "sign out
   everywhere" it belongs to, and when they really last signed in. */
export function sessions(secret, maxAge) {
  const mac = (v) => crypto.createHmac("sha256", secret).update(v).digest();
  return {
    make: (uid, epoch, at = Date.now(), now = Date.now()) => { const v = [uid, now, epoch, at].join("|"); return v + "." + mac(v).toString("hex"); },
    read(t, now = Date.now()) {
      if (typeof t !== "string" || t.length > 400) return null;
      const i = t.lastIndexOf("."); if (i < 0 || !/^[0-9a-f]{64}$/.test(t.slice(i + 1))) return null;
      if (!crypto.timingSafeEqual(Buffer.from(t.slice(i + 1), "hex"), mac(t.slice(0, i)))) return null;
      const [uid, iat, epoch, at] = t.slice(0, i).split("|"), made = Number(iat);
      if (!uid || !(made > 0) || now - made > maxAge || made > now + 6e4) return null;
      return { uid, iat: made, epoch: Number(epoch) || 0, at: Number(at) || made };
    },
  };
}
