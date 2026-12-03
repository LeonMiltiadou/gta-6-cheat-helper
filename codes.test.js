// Intent: the accepted plan for the cheat code page. The page lists 61 published
// codes, none repeated, each backed by at least two linked guides.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const context = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "codes.js"), "utf8"), context);
const { sources, cheats } = context.window.GTA6;

test("lists 61 cheats in the published category counts", () => {
  const counts = {};
  for (const { category } of cheats) counts[category] = (counts[category] ?? 0) + 1;
  assert.equal(cheats.length, 61);
  assert.deepEqual(counts,
    { Player: 10, Combat: 11, Vehicle: 21, Environment: 3, "Screen filter": 16 });
});

test("gives every cheat its own arrows", () => {
  const owners = new Map();
  for (const { name, code } of cheats) {
    const arrows = code.join(" ");
    assert.match(arrows, /^(up|down|left|right)( (up|down|left|right))*$/, name);
    assert.equal(owners.get(arrows), undefined, `${name} repeats ${owners.get(arrows)}`);
    owners.set(arrows, name);
  }
});

test("backs every cheat with at least two linked guides", () => {
  for (const cheat of cheats) {
    const links = new Set(cheat.sources.map((id) => sources[id]?.url));
    assert.ok(links.size >= 2, `${cheat.name} has fewer than two guides`);
    for (const url of links) assert.match(url ?? "", /^https:\/\//, cheat.name);
  }
});
