/* The app's own screens, built to stand alone: the same code, a person who doesn't
   exist, and no server. `npm run demo` opens it; demo/dist can go on any web host. */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(HERE, "../client"), NEW = path.join(ROOT, "app"), ART = path.join(ROOT, "public/art");
const ours = (f) => path.join(HERE, f), ABOUT = "Atlas, a personal home for finances, career, projects and calendar. The front page is a city street at night with a neon sign for each page. This is a demo with made-up data.";
export default {
  root: ROOT, base: "./", publicDir: false, logLevel: "warn",
  resolve: { alias: [{ find: /^crypto$/, replacement: ours("crypto.js") }] },
  plugins: [{
    name: "demo", enforce: "pre",
    resolveId(s, from) {
      if (/(^|\/)store\.js$/.test(s) && from?.startsWith(NEW)) return ours("store.js");
      if (s === "@simplewebauthn/browser") return ours("crypto.js");
      if (/pdfText\.js$/.test(s)) return ours("pdf.js");
    },
    /* the pictures sit beside the page */
    transformIndexHtml: { order: "pre", handler: (h) => h.replace(/\/art\/([\w.-]+)\?v=\d+/g, "$1").replace(/\s*<link rel="(manifest|apple-touch-icon|icon)"[^>]*>/g, "").replace("<title>Atlas</title>", `<title>Atlas</title>\n    <meta name="claude:search" content="${ABOUT}">`).replace("<head>", "<head>\n    <script>window.ART=(f)=>f;window.DEMO=1</script>") },
    closeBundle() { for (const f of fs.readdirSync(ART)) fs.copyFileSync(path.join(ART, f), ours("dist/" + f)); },
  }],
  build: { outDir: ours("dist"), emptyOutDir: true, assetsInlineLimit: 0, chunkSizeWarningLimit: 2000, rollupOptions: { input: path.join(ROOT, "index.html"), output: { entryFileNames: "js/[name].js", chunkFileNames: "js/[name].js", assetFileNames: "js/[name][extname]" } } },
  preview: { port: 4173, open: true },
};
