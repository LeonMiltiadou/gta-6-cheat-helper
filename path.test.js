// Intent: the accepted plan for the unlock path, ranking and linked ticks. Every cheat is
// on the path once and ranked once, a lower place never scores higher, the stops between
// the story and the Lazer follow the ranking, and a tick fills in what its target includes.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const nodePath = require("node:path");
const vm = require("node:vm");

const context = vm.createContext({ window: {} });
for (const file of ["codes.js", "ranks.js", "path.js"]) {
  vm.runInContext(fs.readFileSync(nodePath.join(__dirname, file), "utf8"), context);
}
const { cheats, ranks, path, alsoTicks } = context.window.GTA6;
// Arrays from the vm context have another Array prototype, which deepEqual rejects.
const here = (value) => JSON.parse(JSON.stringify(value));

const ids = here(cheats.map((cheat) => cheat.id)).sort();
const onStop = (stop) => stop[3].flatMap((run) => run[2]);

test("puts every cheat on the path once and ranks it once", () => {
  assert.deepEqual(here(path.flatMap(onStop)).sort(), ids);
  assert.deepEqual(here(ranks.map(([id]) => id)).sort(), ids);
});

test("never gives a lower place a higher fun and useful total", () => {
  ranks.slice(1).forEach(([id, fun, useful], i) => {
    const [above, aboveFun, aboveUseful] = ranks[i];
    assert.ok(fun + useful <= aboveFun + aboveUseful, `${id} outscores ${above}`);
  });
});

test("orders stops 2 to 14 by the best cheat in each", () => {
  const place = new Map(ranks.map(([id], i) => [id, i + 1]));
  assert.equal(path.length, 15);
  const best = path.slice(1, 14).map((stop) => Math.min(...onStop(stop).map((id) => place.get(id))));
  assert.deepEqual(here(best), [...here(best)].sort((a, b) => a - b));
});

const story = ["250-000", "attack-force", "cycle-weather", "unlimited-focus"];
const filled = (id) => here([id, ...alsoTicks(id)]).sort();

test("ticking No Reload fills in the smaller range medals and the story cheats", () => {
  assert.deepEqual(filled("no-reload"), ["no-reload", "max-ammo", "infinite-ammo", ...story].sort());
});

test("ticking the Lazer fills in both cheats of all eight challenge lists", () => {
  assert.deepEqual(filled("hauners-p-996-lazer"), [
    "hauners-p-996-lazer", ...story,
    "airboat-09", "hauners-rhino-tank", "nagasaki-sea-sparrow", "nagasaki-carbon-rs",
    "lapwing-mallard", "progen-emerus", "maibatsu-boomazoom", "truffade-thrax",
    "speeder-700-gt", "bravado-banshee", "tuff-bmx", "65-vapid-dominator",
    "maibatsu-sanchez", "western-zombie-bobber", "vapid-stanier-g2-taxi", "brimstone-golfer",
  ].sort());
});

test("ticking a cheat with its own target fills in only the story cheats", () => {
  assert.deepEqual(filled("fisheye"), ["fisheye", ...story].sort());
});
