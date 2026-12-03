"use strict";

// The rules that keep a device's stars and ticks in step with the saved ones. A change
// that the account has not confirmed is "pending": an id mapped to whether it should be in.
(() => {
  const FIELDS = ["favourites", "unlocked"];

  window.GTA6.sync = {
    FIELDS,
    changes(before, after) {
      const changed = {};
      for (const id of after) if (!before.has(id)) changed[id] = true;
      for (const id of before) if (!after.has(id)) changed[id] = false;
      return changed;
    },
    // The first sign-in on a device only adds: nothing already saved is taken away.
    first(uid, device) {
      const pending = {};
      for (const field of FIELDS) {
        pending[field] = Object.fromEntries([...device[field]].map((id) => [id, true]));
      }
      return { uid, saved: false, pending };
    },
    // A signed-out device remembers whose account it last saved to, and in "since" what
    // has changed after the sign-out.
    away(account) {
      const since = account.since ?? Object.fromEntries(FIELDS.map((field) => [field, {}]));
      return { ...account, since };
    },
    // The same person carries on and sends only what changed. Anyone else gets what was
    // ticked since the sign-out, never the earlier person's ticks.
    back(account, uid) {
      const { since, ...same } = account;
      if (account.uid === uid) return same;
      const ticked = FIELDS.map((field) =>
        [field, Object.keys(since?.[field] ?? {}).filter((id) => since[field][id])]);
      return this.first(uid, Object.fromEntries(ticked));
    },
    // What the device shows: the saved ids, with the pending changes on top.
    overlay(saved, pending) {
      const ids = new Set(saved);
      for (const [id, wanted] of Object.entries(pending)) {
        if (wanted) ids.add(id);
        else ids.delete(id);
      }
      return ids;
    },
    // A confirmed save settles what it carried. A change made since it left stays pending.
    settle(pending, sent) {
      const left = {};
      for (const field of FIELDS) {
        left[field] = Object.fromEntries(Object.entries(pending[field])
          .filter(([id, wanted]) => sent[field][id] !== wanted));
      }
      return left;
    },
    waiting: (account) => FIELDS.some((field) => Object.keys(account.pending[field]).length),
  };
})();
