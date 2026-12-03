// Intent: the accepted plans for publishing and for helping search engines. Only the page's
// own files go public; the two published pages hold every cheat for readers that run no
// scripts; each page has its own title and names its web.app address as the main one.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");

const context = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "codes.js"), "utf8"), context);
const { cheats } = context.window.GTA6;

const out = fs.mkdtempSync(path.join(os.tmpdir(), "site-"));
test.after(() => fs.rmSync(out, { recursive: true, force: true }));
execFileSync(process.execPath, [path.join(__dirname, "site.js"), out]);
const published = (file) => fs.readFileSync(path.join(out, file), "utf8");

// What a reader that runs no scripts is shown, one line of text per element.
const words = (html) => html.replace(/<(script|style)\b.*?<\/\1>/gs, "")
  .replace(/<\/(h\d|p|li)>/g, "\n").replace(/<[^>]+>/g, "")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");

test("publishes the page's own files and nothing else", () => {
  assert.deepEqual(fs.readdirSync(out).filter((file) => !/^google[0-9a-f]+\.html$/.test(file)).sort(), [
    "account.js", "app.js", "cheat-codes.html", "codes.js", "config.js", "icon.svg", "index.html",
    "pages.js", "path.js", "ranks.js", "robots.txt", "scenes.js", "share.png", "sitemap.xml",
    "style.css", "sync.js",
  ]);
});

test("writes every cheat's name, effect, challenge and arrows into the cheat list page", () => {
  const entries = published("cheat-codes.html").split("<li>").slice(1).map((entry) => words(entry));
  assert.equal(entries.length, cheats.length);
  for (const { name, effect, unlock, code } of cheats) {
    const entry = entries.map((text) => text.split("\n")).find((lines) => lines[0] === name);
    assert.ok(entry, `${name} is missing`);
    assert.ok(entry[1].startsWith(effect), `${name} has another effect: ${entry[1]}`);
    assert.equal(entry[2], `Unlock: ${unlock}`, name);
    assert.deepEqual(entry[3].replace(/^Arrows: |\.$/g, "").split(/[,;] /), [...code], name);
  }
});

test("writes every cheat's name and challenge into the unlock path page", () => {
  const lines = words(published("index.html")).split("\n").map((line) => line.trim());
  for (const { name, unlock } of cheats) {
    assert.ok(lines.includes(`${name}. Unlock: ${unlock}`), `${name} is missing`);
  }
});

test("gives each page its own title and description, and its web.app address as the main one", () => {
  const origin = "https://cheat-postcards-becd.web.app";
  const wanted = [
    ["index.html", "How to unlock all 61 GTA 6 cheats", `${origin}/`],
    ["cheat-codes.html", "GTA 6 cheat codes: all 61 for PS5 and Xbox", `${origin}/cheat-codes`],
  ];
  const descriptions = new Set();
  for (const [file, title, address] of wanted) {
    const html = published(file);
    assert.equal(html.match(/<title>(.*?)<\/title>/)[1], title);
    assert.equal(html.match(/<link rel="canonical" href="(.*?)">/)[1], address);
    descriptions.add(html.match(/<meta name="description" content="(.+?)">/)[1]);
    assert.ok(published("sitemap.xml").includes(`<loc>${address}</loc>`), `${address} is not in the sitemap`);
  }
  assert.equal(descriptions.size, 2);
  assert.ok(published("robots.txt").includes(`\nSitemap: ${origin}/sitemap.xml\n`));
});
