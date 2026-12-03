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
  const signOutButton = document.getElementById("sign-out");
  const remove = document.getElementById("delete-saved");

  // Which account this device saves to, and what it still has to send. Read from storage
  // each time so two open tabs do not overwrite each other's pending changes.
  let held = null;
  function read() {
    try {
      held = JSON.parse(localStorage.getItem(KEY));
    } catch {
      // The copy in memory stands in; app.js already warns that nothing will be kept.
    }
    return held;
  }
  function write(account) {
    held = account;
    try {
      if (account) localStorage.setItem(KEY, JSON.stringify(account));
      else localStorage.removeItem(KEY);
    } catch {
      // As above.
    }
  }

  let firebase = null;
  let loadFailed = false;
  let user = null;
  let stopListening = () => {};
  // field/id, or "first", mapped to the newest write sent for it and not yet answered.
  const sent = new Map();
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
    return user && account?.uid === user.uid ? account : null;
  }

  function render() {
    if (!firebase && !loadFailed) return;
    const account = read();
    const waiting = Boolean(account && sync.waiting(account));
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
    signIn.hidden = loadFailed || Boolean(user);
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
    leave();
  }

  function leave() {
    write(null);
    firebase.signOut(firebase.auth).catch(failed);
  }

  function track(keys, request, confirm) {
    const ticket = Symbol();
    for (const key of keys) sent.set(key, ticket);
    const owner = user.uid;
    request.then(() => {
      const account = read();
      // A later write for the same id is still on its way, so that id stays pending.
      const latest = keys.filter((key) => sent.get(key) === ticket);
      for (const key of latest) sent.delete(key);
      if (account?.uid !== owner) return;
      confirm(account, latest);
      write(account);
      refused = false;
      send();
      render();
    }, (error) => {
      for (const key of keys) if (sent.get(key) === ticket) sent.delete(key);
      const account = read();
      if (account?.uid !== owner || user?.uid !== owner) return;
      if (error.code === "not-found" && account.saved) gone();
      else failed();
    });
  }

  function send() {
    const account = mine();
    if (!account || deleting) return;
    const { arrayUnion, arrayRemove, setDoc, updateDoc } = firebase;
    // Only the first save may create the record; later ones fail if it has been deleted.
    if (!account.saved) {
      if (sent.has("first")) return;
      const adds = {};
      const data = {};
      for (const field of sync.FIELDS) {
        adds[field] = Object.keys(account.pending[field]).filter((id) => account.pending[field][id]);
        if (adds[field].length) data[field] = arrayUnion(...adds[field]);
      }
      track(["first"], setDoc(record(), data, { merge: true }), (now) => {
        now.saved = true;
        for (const field of sync.FIELDS) {
          for (const id of adds[field]) if (now.pending[field][id]) delete now.pending[field][id];
        }
      });
      return;
    }
    for (const field of sync.FIELDS) {
      for (const wanted of [true, false]) {
        const ids = Object.keys(account.pending[field]).filter((id) =>
          account.pending[field][id] === wanted && !sent.has(`${field}/${id}/${wanted}`));
        if (!ids.length) continue;
        for (const id of ids) sent.delete(`${field}/${id}/${!wanted}`);
        const keys = ids.map((id) => `${field}/${id}/${wanted}`);
        const change = (wanted ? arrayUnion : arrayRemove)(...ids);
        track(keys, updateDoc(record(), { [field]: change }), (now, latest) => {
          for (const key of latest) {
            const id = key.split("/")[1];
            if (now.pending[field][id] === wanted) delete now.pending[field][id];
          }
        });
      }
    }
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
    sent.clear();
    current = refused = deleting = false;
    user = next;
    if (!user) {
      write(null);
    } else {
      note = "";
      if (!mine()) write(sync.first(user.uid, progress.all()));
      listen();
      send();
    }
    render();
  }

  progress.listen((field, changed) => {
    note = "";
    const account = read();
    if (account) {
      Object.assign(account.pending[field], changed);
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
    leave();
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
      leave();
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
