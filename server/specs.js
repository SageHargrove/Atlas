/* How much of a project's written plan is done, read from the plan itself. People
   who write a spec first keep a tasks.md of checkboxes beside it, and the box is
   ticked in the same commit as the work. So counting boxes is always up to date,
   and nobody has to keep a percentage by hand.

   Knows the layouts of OpenSpec, Spec Kit and Kiro. Pure except fetchSpecs. */
const WHERE = [
  [/(?:^|\/)openspec\/changes\/archive\/([^/]+)\/tasks\.md$/, true],
  [/(?:^|\/)openspec\/changes\/([^/]+)\/tasks\.md$/, false],
  [/(?:^|\/)(?:\.specify\/)?specs\/([^/]+)\/tasks\.md$/, false],
  [/(?:^|\/)\.kiro\/specs\/([^/]+)\/tasks\.md$/, false],
];
/* what a path is the plan for, or null when it isn't a plan */
export function specOf(path) {
  for (const [re, over] of WHERE) {
    const m = re.exec(String(path || "")); if (!m) continue;
    /* "2026-05-01-add-login" and "003-add-login" are both "add login" */
    const n = m[1].replace(/^\d{4}-\d{2}-\d{2}-/, "").replace(/^\d{1,4}-(?=[a-z])/i, "").replace(/[-_]+/g, " ").trim().slice(0, 60);
    return { n: n || m[1].slice(0, 60), over };
  }
  return null;
}
/* the boxes, and the first few that are still open */
export function readTasks(text) {
  let a = 0, b = 0; const left = [];
  for (const [, x, t] of String(text || "").slice(0, 200000).matchAll(/^\s*(?:[-*+]|\d+[.)])\s+\[([ xX])\]\*?\s*(.*)$/gm)) {
    b++;
    if (x !== " ") a++; else if (left.length < 8) left.push(t.replace(/^\d+(?:\.\d+)*\.?\s+/, "").replace(/\[[PUS\d]+\]\s*/g, "").replace(/[*_`]/g, "").trim().slice(0, 120));
  }
  return { a, b, left: left.filter(Boolean) };
}
/* One call lists every file there is; a plan is only read again when its contents
   have changed. Finished plans that were archived count as all done. A big project
   has hundreds of plans, so the first look reads several at a time. */
export async function fetchSpecs(gh, full, ref, had = []) {
  const tree = await gh(`/repos/${full}/git/trees/${encodeURIComponent(ref)}?recursive=1`);
  const files = (Array.isArray(tree?.tree) ? tree.tree : []).filter((f) => f.type === "blob" && specOf(f.path)).slice(0, 500), was = new Map(had.map((s) => [s.sha, s])), out = Array(files.length);
  let at = 0;
  const some = async () => {
    while (at < files.length) {
      const i = at++, f = files[i], s = specOf(f.path), old = was.get(f.sha); let r = old && { a: old.a, b: old.b, left: old.left || [] };
      if (!r) { const j = await gh(`/repos/${full}/git/blobs/${f.sha}`); r = readTasks(Buffer.from(String(j?.content || ""), "base64").toString("utf8")); }
      out[i] = { n: s.n, sha: f.sha, ...r, ...(s.over ? { over: true, a: r.b, left: [] } : {}) };
    }
  };
  await Promise.all(Array.from({ length: 8 }, some));
  return out.filter((s) => s.b);
}
