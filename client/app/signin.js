/* Who's there: a password, a passkey, or one of the codes kept for a lost device. */
import { el } from "./parts.js";
import { call } from "./store.js";

export function signIn(done) {
  const f = el`<form class="signin"><p class="say">Sign in</p><div class="field"><label for="who">Name</label><input id="who" name="username" autocomplete="username webauthn" autocapitalize="none" spellcheck="false" maxlength="24"></div><div class="field"><label for="pass">Password</label><input id="pass" name="password" type="password" autocomplete="current-password" maxlength="200"></div><div class="field rescue" hidden><label for="code">Recovery code</label><input id="code" name="code" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="60"></div><div class="field invite" hidden><label for="invite">Invite code, if there is one</label><input id="invite" name="invite" autocomplete="off" maxlength="100"></div>
    <div class="two"><button class="go" type="submit">Sign in</button><button class="quiet key" type="button">Use a passkey</button></div><p class="lede err" role="alert"></p><p class="note"><button type="button" class="plain new">Create an account</button>. <button type="button" class="plain lost">Use a recovery code</button>.</p></form>`;
  const err = f.querySelector(".err"), name = f.elements.username, b = [...f.querySelectorAll("button")];
  let making = false, lost = false;
  /* the first person on a server just makes one; after that it takes the invite code */
  f.querySelector(".new").addEventListener("click", (e) => {
    making = !making;
    if (lost) f.querySelector(".lost").click();
    f.querySelector(".say").textContent = making ? "Create an account" : "Sign in";
    f.querySelector(".go").textContent = making ? "Create" : "Sign in";
    e.target.textContent = making ? "Sign in instead" : "Create an account";
    f.elements.password.autocomplete = making ? "new-password" : "current-password";
    f.querySelector(".key").hidden = making;
    f.querySelector(".invite").hidden = !making;
    err.textContent = "";
  });
  f.querySelector(".lost").addEventListener("click", (e) => {
    lost = !lost;
    if (lost && making) f.querySelector(".new").click();
    f.elements.password.closest(".field").hidden = lost;
    f.querySelector(".rescue").hidden = !lost;
    f.querySelector(".key").hidden = lost;
    e.target.textContent = lost ? "Use your password" : "Use a recovery code";
    err.textContent = "";
    if (lost) f.elements.code.focus();
  });
  const run = async (work) => {
    err.textContent = "";
    b.forEach((x) => (x.disabled = true));
    try {
      await work();
      f.remove();
      done();
    } catch (e) {
      /* closing the passkey sheet is a change of mind, not a mistake */
      if (e?.name !== "NotAllowedError") err.textContent = e.message;
      b.forEach((x) => (x.disabled = false));
    }
  };
  f.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!name.value.trim()) return name.focus();
    if (lost) return f.elements.code.value.trim() ? run(() => call("POST", "login/recovery", { username: name.value, code: f.elements.code.value })) : f.elements.code.focus();
    if (!f.elements.password.value) return f.elements.password.focus();
    if (making) return run(async () => {
      await call("POST", "register", { username: name.value, password: f.elements.password.value, invite: f.elements.invite.value });
    });
    run(() => call("POST", "login", { username: name.value, password: f.elements.password.value }));
  });
  f.querySelector(".key").addEventListener("click", () => {
    if (!name.value.trim()) { err.textContent = "Enter your name first."; return name.focus(); }
    run(async () => {
      const { startAuthentication } = await import("@simplewebauthn/browser");
      const optionsJSON = await call("POST", "webauthn/auth/options", { username: name.value });
      await call("POST", "webauthn/auth/verify", { username: name.value, cred: await startAuthentication({ optionsJSON }) });
    });
  });
  return f;
}
