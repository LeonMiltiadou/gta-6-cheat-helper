"use strict";

// Copies what index.html loads, and nothing else, into the folder that is published.
const fs = require("node:fs");
const path = require("node:path");

const out = path.resolve(process.argv[2] ?? path.join(__dirname, ".site"));
const page = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
const loaded = [...page.matchAll(/(?:src|href)="([^":]+)"/g)].map((match) => match[1]);

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const file of ["index.html", ...loaded]) fs.copyFileSync(path.join(__dirname, file), path.join(out, file));
