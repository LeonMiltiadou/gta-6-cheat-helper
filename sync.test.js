// Intent: the accepted plan for sign-in. Each change is saved on its own so two devices do
// not overwrite each other, and the first sign-in on a device adds its ticks to the saved ones.
// After a sign-out the device remembers whose ticks it holds, so accounts do not mix.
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

test("a change made while a save was on its way stays pending", () => {
  const sent = { favourites: {}, unlocked: { "max-ammo": true, drunk: true } };
  const now = { favourites: { drunk: true }, unlocked: { "max-ammo": false, drunk: true } };
  assert.deepEqual(here(sync.settle(now, sent)), { favourites: { drunk: true }, unlocked: { "max-ammo": false } });
});

test("after a sign-out, only the same person gets the earlier ticks back into their account", () => {
  const sam = { uid: "sam", saved: true, pending: { favourites: {}, unlocked: { fisheye: true } } };
  const away = sync.away(sam);
  // Signed out, one cheat is ticked and another unticked.
  for (const changed of [away.pending, away.since]) Object.assign(changed.unlocked, { drunk: true, "max-ammo": false });

  const same = sync.back(away, "sam");
  assert.equal(same.saved, true);
  assert.deepEqual(here(same.pending.unlocked), { fisheye: true, drunk: true, "max-ammo": false });

  const other = sync.back(away, "alex");
  assert.equal(other.saved, false);
  assert.deepEqual(here(other.pending.unlocked), { drunk: true });
});
