"use strict";

// Google sign-in, and one saved record per person holding their starred and ticked ids.
(() => {
  // Opened from disk the page must make no network request, so no sign-in code loads.
  if (!/^https?:$/.test(location.protocol)) return;

  const { sync, progress } = window.GTA6;
  const emulated = ["localhost", "127.0.0.1"].includes(location.hostname)
    && new URLSearchParams(location.search).has("emulator");
  const config = emulated
    ? { apiKey: "demo-key", authDomain: "demo-gta6.firebaseapp.com", projectId: "demo-gta6" }
    : window.GTA6.firebase;
  if (!config) return;

  const SDK = "https://www.gstatic.com/firebasejs/13.4.0";
  const KEY = "gta6-account";
  const PATIENCE = 5000;
  const RETRY = 30000;
  const KEPT = "Progress is kept on this device.";

  const box = document.getElementById("account");
  const line = document.getElementById("account-line");
  const signIn = document.getElementById("sign-in");
  const emailNote = document.getElementById("email-note");
  const signOutButton = document.getElementById("sign-out");
  const remove = document.getElementById("delete-saved");

  // Which account this device saves to, and what it still has to send. Read from storage
  // each time so two open tabs do not overwrite each other's pending changes.
  let held = null;
  // Once storage refuses a write, what it holds is out of date and memory is the record.
  let unwritable = false;
  function read() {
    if (unwritable) return held;
    try {
      held = JSON.parse(localStorage.getItem(KEY));
    } catch {
      // Storage that cannot be read leaves the copy in memory; app.js warns about storage.
    }
    return held;
  }
  function write(account) {
    held = account;
    try {
      if (account) localStorage.setItem(KEY, JSON.stringify(account));
      else localStorage.removeItem(KEY);
    } catch {
      unwritable = true;
    }
  }

  let firebase = null;
  let loadFailed = false;
  let user = null;
  let stopListening = () => {};
  // The one save sent and not yet answered. Changes made meanwhile wait in pending.
  let saving = null;
  let current = false; // the last thing heard came from the server
  let refused = false;
  let slow = false;
  let slowTimer = null;
  let retryTimer = null;
  let deleting = false;
  let note = "";

  const record = () => firebase.doc(firebase.db, "people", user.uid);

  function mine() {
    const account = read();
    return user && account?.uid === user.uid && !account.since ? account : null;
  }

  function render() {
    if (!firebase && !loadFailed) return;
    const account = read();
    const waiting = Boolean(user && account && sync.waiting(account));
    const unsettled = Boolean(user) && (waiting || !current || deleting);
    if (!unsettled) {
      clearTimeout(slowTimer);
      slowTimer = null;
      slow = false;
    } else if (!slowTimer && !slow) {
      slowTimer = setTimeout(() => { slowTimer = null; slow = true; render(); }, PATIENCE);
    }
    const stuck = refused || slow || !navigator.onLine;

    let text;
    if (loadFailed) {
      text = `Sign-in could not load; reload the page to try again. ${account
        ? "Your ticks are saved on this device." : KEPT}`;
    } else if (!user) {
      text = note || KEPT;
    } else if (deleting) {
      text = stuck ? "Signed in. Your saved progress is not deleted yet." : "Signed in. Deleting your saved progress.";
    } else if (user && note) {
      // What became of a deletion outranks the usual account line.
      text = note;
    } else if (waiting && stuck) {
      text = "Signed in. Not saved to your account yet; your ticks are saved on this device.";
    } else if (stuck) {
      text = "Signed in, but your account can't be reached. Ticks are saved on this device.";
    } else if (unsettled) {
      text = "Signed in. Saving to your account.";
    } else {
      text = "Signed in. Progress is saved to your account.";
    }
    // Rewriting the same words would make a screen reader say them again.
    if (line.textContent !== text) line.textContent = text;
    signIn.hidden = emailNote.hidden = loadFailed || Boolean(user);
    signOutButton.hidden = remove.hidden = !user;
    remove.disabled = deleting;
    box.hidden = false;
  }

  // A rejected write stays pending and is sent again later.
  function failed() {
    refused = true;
    retryTimer ??= setTimeout(() => { retryTimer = null; send(); }, RETRY);
    render();
  }

  // The record was deleted from another device, so this one must not write it back.
  function gone() {
    note = "Your saved progress was deleted. Ticks stay on this device.";
    leave(unsaved());
  }

  // With the record gone, the device's ticks are still this person's, none of them saved.
  const unsaved = () => ({ ...sync.first(user.uid, progress.all()), others: read()?.others });

  function leave(account) {
    write(sync.away(account));
    firebase.signOut(firebase.auth).catch(failed);
  }

  function send() {
    const account = mine();
    if (!account || deleting || saving) return;
    if (account.saved && !sync.waiting(account)) return;
    const { arrayUnion, arrayRemove, setDoc, writeBatch } = firebase;
    const sending = structuredClone(account.pending);
    const ids = (field, wanted) => Object.keys(sending[field]).filter((id) => sending[field][id] === wanted);
    let request;
    // Only the first save may create the record; later ones fail if it has been deleted.
    if (!account.saved) {
      const data = {};
      for (const field of sync.FIELDS) {
        // Removals wait for the next save: one write cannot both add to and remove from a list.
        for (const id of ids(field, false)) delete sending[field][id];
        if (ids(field, true).length) data[field] = arrayUnion(...ids(field, true));
      }
      request = setDoc(record(), data, { merge: true });
    } else {
      const batch = writeBatch(firebase.db);
      for (const field of sync.FIELDS) {
        for (const wanted of [true, false]) {
          if (!ids(field, wanted).length) continue;
          batch.update(record(), { [field]: (wanted ? arrayUnion : arrayRemove)(...ids(field, wanted)) });
        }
      }
      request = batch.commit();
    }

    const ticket = Symbol();
    const owner = user.uid;
    saving = ticket;
    request.then(() => {
      if (saving !== ticket) return;
      saving = null;
      const now = read();
      if (now?.uid !== owner) return;
      now.saved = true;
      now.pending = sync.settle(now.pending, sending);
      write(now);
      refused = false;
      send();
      render();
    }, (error) => {
      if (saving !== ticket) return;
      saving = null;
      const now = read();
      if (now?.uid !== owner) return;
      if (error.code === "not-found" && now.saved) gone();
      else failed();
    });
  }

  function listen() {
    stopListening();
    const owner = user.uid;
    stopListening = firebase.onSnapshot(record(), { includeMetadataChanges: true }, (snapshot) => {
      current = !snapshot.metadata.fromCache;
      const account = mine();
      // A read says nothing about a refused write, which is still pending.
      if (current && account && !sync.waiting(account)) refused = false;
      // A cached answer can be empty only because the server has not been heard from.
      if (current && account && !deleting) {
        if (snapshot.exists()) {
          for (const field of sync.FIELDS) {
            progress.replace(field, sync.overlay(snapshot.data()[field] ?? [], account.pending[field]));
          }
        } else if (account.saved && !snapshot.metadata.hasPendingWrites) {
          gone();
        }
      }
      render();
    }, () => {
      current = false;
      failed();
      setTimeout(() => { if (user?.uid === owner) listen(); }, RETRY);
    });
  }

  function signedIn(next) {
    stopListening();
    stopListening = () => {};
    saving = null;
    current = refused = deleting = false;
    user = next;
    const account = read();
    if (!user) {
      if (account) write(sync.away(account));
    } else {
      note = "";
      if (!account) {
        write(sync.first(user.uid, progress.all()));
      } else {
        const resumed = sync.back(account, user.uid, window.GTA6.alsoTicks);
        write(resumed);
        // Someone else's ticks leave the screen before this person's saved ones arrive.
        if (account.uid !== user.uid) {
          for (const field of sync.FIELDS) progress.replace(field, new Set(Object.keys(resumed.pending[field])));
        }
      }
      listen();
      send();
    }
    render();
  }

  progress.listen((field, changed) => {
    note = "";
    const account = read();
    if (account) {
      Object.assign((account.since ?? account.pending)[field], changed);
      write(account);
      send();
    }
    if (firebase) render();
  });

  signIn.addEventListener("click", () => {
    note = "";
    const google = new firebase.GoogleAuthProvider();
    // Without this a shared device goes straight back into the last account used.
    google.setCustomParameters({ prompt: "select_account" });
    firebase.signInWithPopup(firebase.auth, google).catch((error) => {
      if (["auth/popup-closed-by-user", "auth/cancelled-popup-request"].includes(error.code)) return;
      note = error.code === "auth/popup-blocked"
        ? `Your browser blocked the sign-in window. Allow pop-ups and try again. ${KEPT}`
        : `Sign-in did not work. ${KEPT}`;
      render();
    });
  });

  signOutButton.addEventListener("click", () => {
    note = "";
    leave(read() ?? unsaved());
    signIn.hidden = false;
    signIn.focus();
  });

  remove.addEventListener("click", () => {
    if (!window.confirm("Delete the stars and ticks saved to your account? The ones on this device stay.")) return;
    // A deletion queued while offline would be forgotten if the page closed first.
    if (!navigator.onLine || !current) {
      note = "Signed in. Your account can't be reached, so nothing was deleted. Try again later.";
      render();
      return;
    }
    deleting = true;
    render();
    firebase.deleteDoc(record()).then(() => {
      note = "Your saved progress is deleted. Ticks stay on this device.";
      leave(unsaved());
      signIn.hidden = false;
      signIn.focus();
    }, () => {
      deleting = false;
      note = "Signed in. Your saved progress could not be deleted. Try again later.";
      send();
      render();
    });
  });

  window.addEventListener("online", () => { note = ""; refused = false; send(); render(); });
  window.addEventListener("offline", () => render());

  async function load() {
    const [app, auth, store] = await Promise.all(
      ["app", "auth", "firestore"].map((part) => import(`${SDK}/firebase-${part}.js`)));
    const instance = app.initializeApp(config);
    const loaded = { ...auth, ...store, auth: auth.getAuth(instance), db: store.getFirestore(instance) };
    if (emulated) {
      auth.connectAuthEmulator(loaded.auth, "http://127.0.0.1:9099", { disableWarnings: true });
      store.connectFirestoreEmulator(loaded.db, "127.0.0.1", 8080);
    }
    firebase = loaded;
    firebase.onAuthStateChanged(firebase.auth, signedIn);
  }

  load().catch(() => {
    loadFailed = true;
    render();
  });
})();
