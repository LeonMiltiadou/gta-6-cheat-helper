// Intent: the accepted plan's done check. Tests of the access rules fail if a stranger, or a
// second account, can read or change your record. Run with `npm test`, which starts the
// local database emulator that this talks to.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const host = process.env.FIRESTORE_EMULATOR_HOST;
const root = `http://${host}/v1/projects/demo-gta6/databases/(default)/documents`;

// The emulator takes unsigned tokens, so a test can be any account.
const part = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
const as = (uid) => uid && `${part({ alg: "none" })}.${part({
  sub: uid, user_id: uid, aud: "demo-gta6", iss: "https://securetoken.google.com/demo-gta6",
  firebase: { sign_in_provider: "google.com" },
})}.`;

async function ask(uid, method, path, body) {
  assert.ok(host, "no database emulator: run npm test");
  const response = await fetch(`${root}/${path}`, {
    method,
    headers: uid ? { authorization: `Bearer ${as(uid)}` } : {},
    body: body && JSON.stringify(body),
  });
  return response.status;
}

const list = (...ids) => ({ arrayValue: { values: ids.map((id) => ({ stringValue: id })) } });
const mine = { fields: { favourites: list("hauners-rhino-tank"), unlocked: list("max-ammo") } };
const theirs = { fields: { unlocked: list("drunk") } };

test("you can create, read, change and delete your own record", async () => {
  assert.equal(await ask("you", "PATCH", "people/you", mine), 200);
  assert.equal(await ask("you", "GET", "people/you"), 200);
  assert.equal(await ask("you", "PATCH", "people/you", theirs), 200);
  assert.equal(await ask("you", "DELETE", "people/you"), 200);
});

for (const [who, uid] of [["a stranger", null], ["a second account", "friend"]]) {
  test(`${who} cannot read, change, delete or list your record`, async () => {
    assert.equal(await ask("you", "PATCH", "people/you", mine), 200);
    assert.equal(await ask(uid, "GET", "people/you"), 403);
    assert.equal(await ask(uid, "PATCH", "people/you", theirs), 403);
    assert.equal(await ask(uid, "DELETE", "people/you"), 403);
    assert.equal(await ask(uid, "GET", "people"), 403);
    assert.equal(await ask("you", "GET", "people/you"), 200);
  });
}

test("a record holds only short lists of ids", async () => {
  const refused = [
    { fields: { email: { stringValue: "someone" } } },
    { fields: { unlocked: { stringValue: "max-ammo" } } },
    { fields: { unlocked: list(...Array.from({ length: 201 }, (_, i) => `cheat-${i}`)) } },
    { fields: { favourites: list("x".repeat(6001)) } },
  ];
  for (const body of refused) assert.equal(await ask("you", "PATCH", "people/you", body), 403);
});

test("nothing outside the people records can be written", async () => {
  assert.equal(await ask("you", "PATCH", "other/you", mine), 403);
});
