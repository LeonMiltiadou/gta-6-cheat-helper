// Intent: the accepted plan for sign-in. Each change is saved on its own so two devices do
// not overwrite each other, and the first sign-in on a device adds its ticks to the saved ones.
// After a sign-out the device remembers whose ticks it holds, so accounts do not mix, and what
// one person had not saved waits for them. A tick carried to another account brings the
// cheats it includes, as the accepted plan's tick rule says. The accepted plan for the better
// sign-in: after an account is deleted, this device's ticks return to the same Google account
// and never to a different one, and clearing the device forgets whose ticks it held.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const nodePath = require("node:path");
const vm = require("node:vm");

const context = vm.createContext({ window: { GTA6: {} } });
for (const file of ["path.js", "sync.js"]) {
  vm.runInContext(fs.readFileSync(nodePath.join(__dirname, file), "utf8"), context);
}
const { sync, alsoTicks } = context.window.GTA6;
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

// Sam signs out with one tick the account has not confirmed, then ticks and unticks.
const signedOut = () => {
  const away = sync.away({ uid: "sam", saved: true, pending: { favourites: {}, unlocked: { fisheye: true } } });
  Object.assign(away.since.unlocked, { drunk: true, "cycle-weather": false });
  return away;
};

test("after a sign-out, the same person sends what is unsaved and what changed since", () => {
  const same = sync.back(signedOut(), "sam", alsoTicks);
  assert.equal(same.saved, true);
  assert.deepEqual(here(same.pending.unlocked), { fisheye: true, drunk: true, "cycle-weather": false });
});

test("someone else gets the ticks made since, with the cheats they include", () => {
  const other = sync.back(signedOut(), "alex", alsoTicks);
  assert.equal(other.saved, false);
  // Drunk includes the story cheats, less the one unticked since the sign-out.
  assert.deepEqual(sorted(Object.keys(other.pending.unlocked)),
    ["250-000", "attack-force", "drunk", "unlimited-focus"]);
  assert.ok(Object.values(other.pending.unlocked).every((wanted) => wanted === true));
});

test("what one person had not saved waits while someone else uses the device", () => {
  const other = sync.back(signedOut(), "alex", alsoTicks);
  // Alex's changes are saved, then Alex signs out and Sam returns.
  other.pending = sync.settle(other.pending, other.pending);
  const sam = sync.back(sync.away(other), "sam", alsoTicks);
  assert.equal(sam.saved, true);
  assert.deepEqual(here(sam.pending.unlocked), { fisheye: true });
});

// Sam's account is fully saved when it ends: only what the device showed is left of it.
const ended = (extra) => ({
  ...sync.away({ uid: "sam", google: "g-sam", saved: true, pending: { favourites: {}, unlocked: {} } },
    { favourites: new Set(["hauners-rhino-tank"]), unlocked: new Set(["max-ammo", "fisheye"]) }),
  ...extra,
});

test("a deleted account's Google owner gets this device's ticks under the new id", () => {
  const away = ended();
  Object.assign(away.since.unlocked, { fisheye: false });
  const again = sync.back(away, "sam-again", alsoTicks, "g-sam");
  assert.equal(again.saved, false);
  assert.deepEqual(sorted(sync.overlay([], again.pending.unlocked)), ["max-ammo"]);
  assert.deepEqual(sorted(sync.overlay([], again.pending.favourites)), ["hauners-rhino-tank"]);
});

test("another Google account never gets them, and its visit does not lose them", () => {
  const alex = sync.back(ended({ lost: true }), "alex", alsoTicks, "g-alex");
  assert.deepEqual(here(alex.pending), { favourites: {}, unlocked: {} });
  const again = sync.back(sync.away(alex), "sam-again", alsoTicks, "g-sam");
  assert.deepEqual(sorted(sync.overlay([], again.pending.unlocked)), ["fisheye", "max-ammo"]);
});

test("an account that still exists is not sent what the device showed at the sign-out", () => {
  // Another device may have unticked these since, and the saved record is what counts.
  const again = sync.back(ended(), "sam", alsoTicks, "g-sam");
  assert.deepEqual(here(again.pending), { favourites: {}, unlocked: {} });
  assert.equal(again.saved, true);
});

test("clearing the device keeps only what other people have not saved", () => {
  assert.equal(sync.cleared({ uid: "alex", saved: true, pending: { favourites: {}, unlocked: {} }, others: {} }), null);
  const alex = sync.back(signedOut(), "alex", alsoTicks, "g-alex");
  const left = sync.cleared(alex);
  assert.equal(left.uid, null);
  const sam = sync.back(left, "sam", alsoTicks, "g-sam");
  assert.deepEqual(here(sam.pending.unlocked), { fisheye: true });
});
