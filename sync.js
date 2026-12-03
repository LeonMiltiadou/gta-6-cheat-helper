"use strict";

// The rules that keep a device's stars and ticks in step with the saved ones. A change
// that the account has not confirmed is "pending": an id mapped to whether it should be in.
(() => {
  const FIELDS = ["favourites", "unlocked"];
  const none = () => Object.fromEntries(FIELDS.map((field) => [field, {}]));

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
    // A signed-out device remembers whose account it last saved to. Changes made from then
    // on collect in "since", apart from what that account has not confirmed. "had" is what
    // the device showed at the sign-out: all that is left of it if the account is deleted.
    away(account, device) {
      if (account.since) return account;
      const had = device && Object.fromEntries(FIELDS.map((field) => [field, [...device[field]]]));
      return { ...account, since: none(), had };
    },
    // The same person carries on with what changed since. Anyone else gets what was ticked
    // since the sign-out, never the earlier person's ticks. What the earlier person had not
    // saved waits in "others" until they return, because it is stored nowhere else; so does
    // everything of an account marked "lost": its saved record was deleted, from this device
    // or elsewhere, or its sign-in ended unasked and may have been.
    // A person is known by their Google account id too: a deleted account that signs in
    // again gets a new Firebase id.
    back(account, uid, alsoTicks, google) {
      const { since = none(), others, ...earlier } = account;
      const waitingFor = { ...others };
      const theirs = (kept) => kept.uid === uid || Boolean(google) && kept.google === google;
      const same = theirs(earlier);
      if (!same && (earlier.lost || this.waiting(earlier))) waitingFor[earlier.uid] = earlier;
      const key = same ? undefined : Object.keys(waitingFor).find((id) => theirs(waitingFor[id]));
      const { had, lost, ...found } = same ? earlier : waitingFor[key] ?? { uid, saved: false, pending: none() };
      delete waitingFor[key];
      // The old record went with the old account, so the new one starts from all it held.
      const next = found.uid === uid ? found : {
        uid,
        saved: false,
        pending: Object.fromEntries(FIELDS.map((field) => [field, Object.fromEntries([
          ...had?.[field] ?? [],
          ...Object.keys(found.pending[field]).filter((id) => found.pending[field][id]),
        ].map((id) => [id, true]))])),
      };
      const pending = {};
      for (const field of FIELDS) {
        let changed = since[field];
        if (!same) {
          const ticked = Object.keys(changed).filter((id) => changed[id]);
          // This device already showed some of the cheats a tick includes, so the press
          // did not list them; another account may not have them.
          const included = field === "unlocked"
            ? ticked.flatMap(alsoTicks).filter((id) => changed[id] !== false) : [];
          changed = Object.fromEntries([...ticked, ...included].map((id) => [id, true]));
        }
        pending[field] = { ...next.pending[field], ...changed };
      }
      return { ...next, google: google ?? next.google, pending, others: waitingFor };
    },
    // After "clear this device" nobody's ticks are on it, but what other people have not
    // saved is still stored nowhere else.
    cleared(account) {
      if (!Object.keys(account?.others ?? {}).length) return null;
      return { uid: null, saved: false, pending: none(), since: none(), others: account.others };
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
    count: (account) => FIELDS.reduce((sum, field) => sum + Object.keys(account.pending[field]).length, 0),
    waiting(account) {
      return this.count(account) > 0;
    },
  };
})();
