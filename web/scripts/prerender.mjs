// Runs after `vite build` and the SSR build (see package.json "build").
//
// 1. dist/app.html: the plain SPA shell for every signed-in route. It drops
//    the public SEO tags and adds noindex; vercel.json rewrites to it.
// 2. dist/index.html: the same shell with the landing page rendered into
//    #root, so search engines and link previews (WhatsApp, Facebook,
//    LinkedIn, X), which mostly don't run JavaScript, see real content.
//    Vercel serves it for "/" because real files win over rewrites.
import { readFile, writeFile, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const ssrDir = path.join(root, "dist-ssr");

const template = await readFile(path.join(dist, "index.html"), "utf8");

const SEO_BLOCK = /\s*<!-- seo:start[\s\S]*?<!-- seo:end -->/;
if (!SEO_BLOCK.test(template)) throw new Error("prerender: seo:start/seo:end markers missing from index.html");

const appShell = template
  .replace(SEO_BLOCK, '\n    <meta name="robots" content="noindex" />')
  .replace(/<title>[^<]*<\/title>/, "<title>Threadly</title>");
await writeFile(path.join(dist, "app.html"), appShell);

const { render, isSupabaseConfigured } = await import(path.join(ssrDir, "entry-server.js"));
if (!isSupabaseConfigured) {
  // Without Supabase env vars the app renders its setup screen, which is
  // not what should be indexed. Leave "/" client-rendered.
  console.warn("prerender: VITE_SUPABASE_* not set, skipping landing page prerender");
} else {
  const html = render("/");
  if (!html.includes('class="landing"')) throw new Error("prerender: rendered HTML is not the landing page");
  const page = template
    .replace('<div id="root"></div>', `<div id="root">${html}</div>`)
    // The landing page only uses Inter. Poppins is for the signed-in app.
    .replace("&family=Poppins:wght@400;500;600;700", "");
  await writeFile(path.join(dist, "index.html"), page);
  console.log(`prerender: wrote dist/index.html (${Math.round(page.length / 1024)} KB) and dist/app.html`);
}

await rm(ssrDir, { recursive: true, force: true });
// supabase-js may leave timers running; nothing else to wait for.
process.exit(0);
