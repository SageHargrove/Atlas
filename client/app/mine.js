/* Which of the four pages you kept, and which parts of them there is a reason to
   have. The rest of the app asks here and never has to know that it can change. */
import { ORDER } from "./places.js";
import { PAGES } from "./pages.js";
import { store } from "./store.js";

export const shown = () => { const off = new Set((store.view?.mine?.places || []).filter((p) => p.off).map((p) => p.id)); return ORDER.filter((n) => !off.has(n)); };
export const partsOf = (n) => PAGES[n].parts.filter((p) => !p.off?.(store.view));
export const tabsOf = (n) => { const l = partsOf(n); return PAGES[n].tabs.map((t) => ({ ...t, parts: l.filter((p) => p.tab === t.id) })).filter((t) => t.parts.length); };
