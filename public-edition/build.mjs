/**
 * Builds the open edition (public-edition/site): the app from src/ as plain files that any free web host can serve.
 *   npm run build:public            build
 *   npm run build:public -- --serve build, then try it on http://localhost:4173
 */
import { build } from "esbuild";
import postcss from "postcss";
import tailwind from "@tailwindcss/postcss";
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(here);
const site = path.join(here, "site");
const own = (f) => path.join(here, "src", f);
/** Where the site will be, only for its README and for the preview that X and WhatsApp show under a link. */
const URL_OF_SITE = process.env.SITE_URL ?? "https://umarchannat-afk.github.io/med-nexus/";

/** Packages that only exist on a server, and what takes their place. */
const ALIAS = {
  "next/link": own("shims/next-link.tsx"), "next/navigation": own("shims/next-navigation.ts"), "next/server": own("shims/next-server.ts"), "next/headers": own("shims/next-server.ts"),
  "server-only": own("shims/empty.ts"), "node:fs": own("storage.ts"), "node:path": own("shims/path.ts"), "node:crypto": own("shims/crypto.ts"),
  "pdfjs-dist": path.join(root, "node_modules/pdfjs-dist/legacy/build/pdf.mjs"),
};
/** Files of src/ that work differently without a server. */
const REPLACED = {
  "src/lib/auth/session.ts": "shims/session.ts", "src/lib/ratelimit.ts": "shims/ratelimit.ts", "src/lib/email.ts": "shims/email.ts", "src/lib/db/hydrate.ts": "shims/hydrate.ts",
  "src/lib/content/demo-osce.ts": "shims/demo-content.ts", "src/lib/content/demo-saudi.ts": "shims/demo-content.ts", "src/lib/content/demo-sim.ts": "shims/demo-content.ts",
  "src/components/lecture/CloudSetup.tsx": "KeyStatus.tsx",
};
/** Private course material, server settings and data must never end up in a public file. */
const FORBIDDEN = /^(content\/|\.data\/|\.env|user-lectures|public\/(lecture-assets|test-fixtures)|src\/lib\/content\/demo-(osce|saudi|sim))/;

const edition = {
  name: "open-edition",
  setup(b) {
    b.onResolve({ filter: /^(@\/|\.)/ }, async (a) => {
      if (a.pluginData === "seen") return;
      const r = await b.resolve(a.path, { kind: a.kind, importer: a.importer, resolveDir: a.resolveDir, pluginData: "seen" });
      const other = REPLACED[path.relative(root, r.path)];
      return other ? { path: own(other) } : r;
    });
    b.onLoad({ filter: /src\/lib\/ai\/[^/]+\.ts$/ }, (a) => ({
      contents: `import { setTimeout, clearTimeout } from ${JSON.stringify(own("shims/timers.ts"))};\n${readFileSync(a.path, "utf8")}`, loader: "ts", resolveDir: path.dirname(a.path),
    }));
    b.onLoad({ filter: /globals\.css$/ }, async (a) => ({
      contents: (await postcss([tailwind({ base: root, optimize: true })]).process(readFileSync(a.path, "utf8"), { from: a.path })).css, loader: "css", resolveDir: path.dirname(a.path),
    }));
  },
};

rmSync(site, { recursive: true, force: true });
mkdirSync(site, { recursive: true });
const result = await build({
  absWorkingDir: root,
  entryPoints: { main: own("main.ts"), styles: own("styles.css") },
  outdir: path.join(site, "assets"),
  entryNames: "[name]-[hash]", chunkNames: "[name]-[hash]", assetNames: "[name]-[hash]",
  bundle: true, splitting: true, format: "esm", minify: true, metafile: true, legalComments: "linked",
  target: ["chrome111", "edge111", "firefox128", "safari16.4"],
  tsconfig: path.join(here, "tsconfig.json"), jsx: "automatic",
  loader: { ".woff": "file", ".woff2": "file" },
  alias: ALIAS,
  define: { "process.env.NODE_ENV": '"production"', "process.env.NEXT_PUBLIC_EDITION": '"open"', "process.env.NEXT_PUBLIC_GOOGLE_IMAGE_ENGINE_ID": '""' },
  plugins: [edition],
  logLevel: "warning",
});
const leaked = Object.keys(result.metafile.inputs).filter((f) => FORBIDDEN.test(f));
if (leaked.length) throw new Error(`These files must not be public: ${leaked.join(", ")}`);

for (const dir of ["icons", "medical-images"]) cpSync(path.join(root, "public", dir), path.join(site, dir), { recursive: true });
cpSync(path.join(root, "node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs"), path.join(site, "pdf.worker.min.mjs"));
cpSync(path.join(here, "manifest.webmanifest"), path.join(site, "manifest.webmanifest"));
cpSync(path.join(here, "og.png"), path.join(site, "og.png"));
cpSync(path.join(root, "LICENSE"), path.join(site, "LICENSE"));
writeFileSync(path.join(site, ".nojekyll"), ""); // GitHub Pages: serve the files as they are

const output = (entry) => `assets/${path.basename(Object.entries(result.metafile.outputs).find(([, o]) => o.entryPoint === path.relative(root, own(entry)))[0])}`;
const boot = readFileSync(own("boot.js"), "utf8").trim();
const fill = (text, values) => Object.entries(values).reduce((t, [k, v]) => t.replaceAll(`%${k}%`, () => v), text);
writeFileSync(path.join(site, "index.html"), fill(readFileSync(path.join(here, "index.html"), "utf8"), {
  URL: URL_OF_SITE, BOOT: boot, BOOT_HASH: `sha256-${createHash("sha256").update(boot).digest("base64")}`, MAIN: output("main.ts"), STYLES: output("styles.css"),
}));
writeFileSync(path.join(site, "README.md"), fill(readFileSync(path.join(here, "site-readme.md"), "utf8"), { URL: URL_OF_SITE }));

const files = readdirSync(site, { recursive: true }).map(String).filter((f) => statSync(path.join(site, f)).isFile() && f !== ".nojekyll").sort();
const version = createHash("sha256");
for (const f of files) version.update(f).update(readFileSync(path.join(site, f)));
const offline = files.filter((f) => !/^(index\.html|README\.md|LICENSE|og\.png)$|\.LEGAL\.txt$|\.woff$/.test(f));
writeFileSync(path.join(site, "sw.js"), fill(readFileSync(path.join(here, "sw.js"), "utf8"), { VERSION: version.digest("hex").slice(0, 12), FILES: JSON.stringify(offline) }));

const mb = (list) => (list.reduce((a, f) => a + statSync(path.join(site, f)).size, 0) / 1e6).toFixed(1);
console.log(`public-edition/site: ${files.length + 2} files, ${mb(files)} MB (${mb(offline)} MB kept for offline use)`);

if (process.argv.includes("--serve")) {
  const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".txt": "text/plain" };
  const port = Number(process.env.PORT) || 4173;
  createServer((req, res) => {
    const f = path.join(site, path.normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/\/$/, "/index.html"));
    try {
      const body = readFileSync(f);
      res.writeHead(200, { "content-type": TYPES[path.extname(f)] ?? "application/octet-stream" }).end(body);
    } catch { res.writeHead(404).end("Not found"); }
  }).listen(port, "127.0.0.1", () => console.log(`Open http://localhost:${port}`));
}
