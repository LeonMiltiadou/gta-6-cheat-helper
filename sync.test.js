// Intent: the accepted plan for sign-in. Each change is saved on its own so two devices do
// not overwrite each other, and the first sign-in on a device adds its ticks to the saved ones.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const nodePath = require("node:path");
const vm = require("node:vm");

const context = vm.createContext({ window: { GTA6: {} } });
vm.runInContext(fs.readFileSync(nodePath.join(__dirname, "sync.js"), "utf8"), context);
const { sync } = context.window.GTA6;
// Values from the vm context have other prototypes, which deepEqual rejects.
const here = (value) => JSON.parse(JSON.stringify(value));
const sorted = (ids) => [...ids].sort();

test("a press changes only the cheats it touched", () => {
  const before = new Set(["no-fall-damage", "drunk"]);
  const after = new Set(["drunk", "max-ammo"]);
  assert.deepEqual(here(sync.changes(before, after)), { "max-ammo": true, "no-fall-damage": false });
});

test("the first sign-in adds the device's ticks to the saved ones", () => {
  const account = sync.first("someone", {
    favourites: new Set(["hauners-rhino-tank"]),
    unlocked: new Set(["max-ammo"]),
  });
  assert.deepEqual(sorted(sync.overlay(["drunk"], account.pending.unlocked)), ["drunk", "max-ammo"]);
  assert.deepEqual(sorted(sync.overlay([], account.pending.favourites)), ["hauners-rhino-tank"]);
});

test("a change not yet saved stays on top of what another device saved", () => {
  const shown = sync.overlay(["drunk", "max-ammo"], { "max-ammo": false, fisheye: true });
  assert.deepEqual(sorted(shown), ["drunk", "fisheye"]);
});
