/* Reading the words out of a PDF, in the browser. The library loads only when
   somebody hands one over. */
/* cols keeps the gaps between columns as tabs, for a page that is a table */
export async function extractPdfText(buffer, { cols = false } = {}) {
  const pdfjs = await import("pdfjs-dist");
  if (!globalThis.pdfjsWorker) pdfjs.GlobalWorkerOptions.workerSrc = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  /* pdf.js transfers this buffer to its worker, which DETACHES it — hand over a
     copy or the caller's bytes are gone before they can be uploaded */
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buffer.slice(0)) }).promise;
  let out = "";
  for (let p = 1; p <= doc.numPages; p++) {
    const content = await (await doc.getPage(p)).getTextContent();
    /* PDFs store loose glyph runs, not lines — rebuild lines by vertical
       position, then order each one left to right and restore the gaps. */
    const lines = new Map();
    for (const it of content.items) {
      if (typeof it.str !== "string") continue;
      const y = Math.round(it.transform[5]);
      const key = [...lines.keys()].find((k) => Math.abs(k - y) <= 2) ?? y;
      if (!lines.has(key)) lines.set(key, []);
      lines.get(key).push({ x: it.transform[4], w: it.width || 0, s: it.str });
    }
    for (const [, parts] of [...lines.entries()].sort((a, b) => b[0] - a[0])) {
      let line = "", end = null;
      for (const o of parts.sort((a, b) => a.x - b.x)) {
        if (end != null && o.x - end > 1) line += cols && o.x - end > 14 ? "\t" : " ";
        line += o.s;
        end = o.x + o.w;
      }
      out += line.replace(/ *\t[ \t]*/g, "\t").replace(/[^\S\t]+/g, " ").trim() + "\n";
    }
    out += "\n";
  }
  return { text: out.replace(/\n{3,}/g, "\n\n").trim(), pages: doc.numPages };
}

/* and what the server wants to be sent */
export const toBase64 = (buf) => {
  let s = "";
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
  return btoa(s);
};
