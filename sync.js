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
    // What the device shows: the saved ids, with the pending changes on top.
    overlay(saved, pending) {
      const ids = new Set(saved);
      for (const [id, wanted] of Object.entries(pending)) {
        if (wanted) ids.add(id);
        else ids.delete(id);
      }
      return ids;
    },
    waiting: (account) => FIELDS.some((field) => Object.keys(account.pending[field]).length),
  };
})();
