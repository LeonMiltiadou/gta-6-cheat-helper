// Intent: the accepted plan for publishing. Only the page's own files go public.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

test("publishes the page's own files and nothing else", (t) => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "site-"));
  t.after(() => fs.rmSync(out, { recursive: true, force: true }));
  execFileSync(process.execPath, [path.join(__dirname, "site.js"), out]);
  assert.deepEqual(fs.readdirSync(out).sort(), [
    "account.js", "app.js", "codes.js", "config.js", "index.html",
    "path.js", "ranks.js", "scenes.js", "style.css", "sync.js",
  ]);
});
