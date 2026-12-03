"use strict";

// Builds the folder that is published: what index.html loads, one page for each address with
// the cheats written into it for readers that run no scripts, and the files search engines
// and shared links ask for.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ORIGIN = "https://cheat-postcards-becd.web.app";
const SHARE = "share.png";

const here = (file) => path.join(__dirname, file);
const read = (file) => fs.readFileSync(here(file), "utf8");

const context = vm.createContext({ window: {} });
for (const file of ["codes.js", "ranks.js", "path.js", "pages.js"]) vm.runInContext(read(file), context);
const { cheats, ranks, path: stops, pages, arrowWords } = context.window.GTA6;

const escape = (text) => String(text)
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const byId = new Map(cheats.map((cheat) => [cheat.id, cheat]));

const listed = ranks.map(([id, , , words]) => {
  const { name, effect, unlock, code } = byId.get(id);
  return `<li><h2>${escape(name)}</h2><p>${escape(words ? `${effect} ${words}` : effect)}</p>`
    + `<p>Unlock: ${escape(unlock)}</p><p>${arrowWords(code)}</p></li>`;
});

const walked = stops.map(([title, act, five, runs], i) =>
  `<li><h2>Stop ${i + 1}: ${escape(title)}</h2><p>${escape(act)}</p>`
    + (five ? `<p>First five on the list: ${escape(five)}.</p>` : "")
    + `<ul>${runs.flatMap((run) => run[2]).map((id) => byId.get(id)).map(({ name, unlock }) =>
      `<li><b>${escape(name)}</b>. Unlock: ${escape(unlock)}</li>`).join("\n")}</ul></li>`);

const contents = {
  path: [`<a href="${pages.cheats.address}">All 61 cheat codes with their arrows</a>`, walked],
  cheats: [`<a href="${pages.path.address}">How to unlock all 61, stop by stop</a>`, listed],
};

// A change to index.html that removed what is replaced would otherwise publish without it.
function swap(text, pattern, replacement) {
  if (!pattern.test(text)) throw new Error(`index.html has no ${pattern}`);
  return text.replace(pattern, () => replacement);
}

function build(template, view) {
  const { address, title, description } = pages[view];
  const url = ORIGIN + address;
  const meta = (key, name, value) => `<meta ${key}="${name}" content="${escape(value)}">`;
  const head = [
    `<title>${escape(title)}</title>`,
    meta("name", "description", description),
    `<link rel="canonical" href="${url}">`,
    meta("property", "og:type", "website"),
    meta("property", "og:title", title),
    meta("property", "og:description", description),
    meta("property", "og:url", url),
    meta("property", "og:image", `${ORIGIN}/${SHARE}`),
    meta("property", "og:image:width", "1200"),
    meta("property", "og:image:height", "630"),
    meta("name", "twitter:card", "summary_large_image"),
    // Marks that scripts run before anything is drawn, so style.css can keep the written-out
    // cheats from flashing up ahead of the drawn page.
    `<script>document.documentElement.className = "js";</script>`,
  ].join("\n");
  const [link, items] = contents[view];
  const written = `<div class="plain">\n<p>${link}</p>\n<ol>\n${items.join("\n")}\n</ol>\n</div>`;
  return swap(swap(template, /<title>.*?<\/title>/, head), /<noscript>.*?<\/noscript>/s, written);
}

const out = path.resolve(process.argv[2] ?? here(".site"));
const template = read("index.html");
const loaded = [...template.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)="([^":]+)"/g)]
  .map((match) => match[1]);
// Google Search Console proves ownership by asking for a file it names.
const ownership = fs.readdirSync(__dirname).filter((file) => /^google[0-9a-f]+\.html$/.test(file));

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const file of [...loaded, SHARE, ...ownership]) fs.copyFileSync(here(file), path.join(out, file));
for (const [view, { file }] of Object.entries(pages)) {
  fs.writeFileSync(path.join(out, file), build(template, view));
}
fs.writeFileSync(path.join(out, "sitemap.xml"), [
  `<?xml version="1.0" encoding="UTF-8"?>`,
  `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`,
  ...Object.values(pages).map(({ address }) => `<url><loc>${ORIGIN}${address}</loc></url>`),
  `</urlset>`,
  "",
].join("\n"));
fs.writeFileSync(path.join(out, "robots.txt"), `User-agent: *\nAllow: /\nSitemap: ${ORIGIN}/sitemap.xml\n`);
