"use strict";

// Google sign-in, the account menu and boxes, and one saved record per person holding
// their starred and ticked ids.
(() => {
  // Opened from disk the page must make no network request, so it offers no sign-in.
  if (!/^https?:$/.test(location.protocol)) return;

  const { cheats, sync, progress } = window.GTA6;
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
  // How long another tab is believed to be deleting the account, in case it was closed.
  const DELETING = 120000;
  const KEPT = "Your ticks are safe on this device.";
  const BROWSER = "or open this page in Safari or Chrome.";

  const byId = (id) => document.getElementById(id);
  const fill = (name, text) => {
    for (const node of document.querySelectorAll(`[data-${name}]`)) say(node, text);
  };
  // Rewriting the same words would make a screen reader say them again.
  const say = (node, text) => { if (node.textContent !== text) node.textContent = text; };

  const signInButton = byId("sign-in");
  const chip = byId("chip");
  const menu = byId("menu");
  const signInBox = byId("sign-in-box");
  const accountBox = byId("account-box");
  const deleteBox = byId("delete-box");
  const google = byId("google");
  const signInTrouble = byId("sign-in-trouble");
  const deleteTrouble = byId("delete-trouble");
  const clear = byId("clear");
  const askDelete = byId("delete-account");
  const confirmDelete = byId("confirm-delete");
  const noteBar = byId("note");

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
  const leftSignedIn = (account) => Boolean(account?.uid && !account.since);
  const deletingElsewhere = (account) => Date.now() - account?.deleting < DELETING;

  let firebase = null;
  let loading = false;
  let loadFailed = false;
  let ready = false; // the sign-in code has said who, if anyone, is signed in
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
  let confirming = false; // Google's window is open to confirm a deletion
  let asked = false; // a person here opened Google's window to sign in
  // The ticks a new sign-in is about to add, held until the account's own are known.
  let arriving = null;
  let result = ""; // what became of the last thing a person did, until closed or the next tick

  const record = (uid) => firebase.doc(firebase.db, "people", uid);
  const googleId = (person) => person.providerData.find((p) => p.providerId === "google.com")?.uid;

  function mine() {
    const account = read();
    return user && account?.uid === user.uid && !account.since ? account : null;
  }

  // With the record gone, the device's ticks are still this person's, none of them saved.
  const unsaved = (person) => ({
    ...sync.first(person.uid, progress.all()), google: googleId(person), others: read()?.others,
  });

  function condition() {
    const account = read();
    const waiting = Boolean(user && account && sync.waiting(account));
    const unsettled = Boolean(user) && (waiting || !current || deleting);
    if (!unsettled) {
      clearTimeout(slowTimer);
      slowTimer = null;
      slow = false;
    } else if (!slowTimer && !slow) {
      slowTimer = setTimeout(() => { slowTimer = null; slow = true; sendUncounted(); render(); }, PATIENCE);
    }
    const stuck = refused || slow || !navigator.onLine;
    const failing = stuck && (waiting || deleting);

    let state;
    if (deleting) state = stuck ? "Your account is not deleted yet." : "Deleting your account.";
    else if (failing) {
      state = `Not saved to your account yet. ${unwritable ? "Keep this page open until it is." : KEPT}`;
    } else if (stuck) state = `Your account can't be reached. ${KEPT}`;
    else if (unsettled) state = "Saving to your account.";
    else state = "All changes saved.";

    // Clearing the device throws away anything the account has not confirmed.
    let waits = "";
    if (!user || deleting) waits = "Waiting for your account.";
    else if (waiting) {
      const count = sync.count(account);
      waits = `Waiting for ${count} ${count === 1 ? "change" : "changes"} to save.`;
    } else if (!account?.saved || !current || stuck) waits = "Waiting to reach your account.";
    return { failing, state, waits };
  }

  function render() {
    const account = read();
    const returning = !ready && !loadFailed && leftSignedIn(account);
    const { failing, state, waits } = condition();

    signInButton.hidden = Boolean(user) || returning;
    chip.hidden = !user && !returning;
    chip.disabled = !user;
    chip.setAttribute("aria-label", !user ? "Loading your account"
      : failing ? "Your account, not saved yet" : "Your account");
    byId("chip-alert").hidden = !failing;
    const name = user ? user.displayName || user.email : "";
    fill("initial", [...name][0]?.toUpperCase() ?? "");
    fill("name", name);
    fill("mail", user?.email ?? "");
    fill("state", state);
    const unlocked = cheats.filter((cheat) => progress.all().unlocked.has(cheat.id)).length;
    say(byId("unlocked-count"), `${unlocked} of ${cheats.length}`);
    clear.disabled = Boolean(waits);
    say(byId("clear-waits"), waits);
    byId("switch").disabled = byId("sign-out").disabled = askDelete.disabled = deleting;
    confirmDelete.disabled = confirming;
    google.setAttribute("aria-disabled", !ready);

    const words = failing || deleting ? state : result;
    noteBar.hidden = !words;
    say(byId("note-words"), words);
    byId("note-close").hidden = failing || deleting;
  }

  function tell(words) {
    result = words;
    render();
  }

  // One box or the menu at a time; "back" is the button focus returns to.
  let back = () => null;
  function open(box, opener) {
    closeMenu();
    for (const other of [signInBox, accountBox, deleteBox]) if (other !== box && other.open) other.close();
    back = opener;
    if (!box.open) box.showModal();
  }
  const header = () => (chip.hidden ? signInButton : chip);
  function shut(box) {
    if (!box.open) return;
    box.close();
    dismissed(box);
  }
  function dismissed(box) {
    // Leaving the delete question goes back to the box that asked it.
    if (box === deleteBox && user && !deleting) {
      open(accountBox, header);
      askDelete.focus();
    } else {
      back().focus();
    }
  }
  function closeAll() {
    const inside = [menu, signInBox, accountBox, deleteBox].some((node) => node.contains(document.activeElement));
    closeMenu();
    for (const box of [signInBox, accountBox, deleteBox]) if (box.open) box.close();
    render();
    // After the redraw, so focus goes to whichever header button is there now.
    if (inside) header().focus();
  }
  function closeMenu() {
    menu.hidden = true;
    chip.setAttribute("aria-expanded", "false");
  }

  // A rejected write stays pending and is sent again later.
  function failed() {
    refused = true;
    retryTimer ??= setTimeout(() => { retryTimer = null; send(); }, RETRY);
    sendUncounted();
    render();
  }

  // The record was deleted from another device, so this one must not write it back.
  function gone() {
    if (deletingElsewhere(read())) return;
    leave({ ...unsaved(user), lost: true }, "Your account's saved stars and ticks were deleted. Ticks stay on this device.");
  }

  function stop() {
    stopListening();
    stopListening = () => {};
    saving = arriving = null;
  }

  // The note is written first, so other tabs know this sign-out was asked for. The header
  // changes at once, without waiting for the sign-in code to answer.
  function leave(account, words) {
    write(account && sync.away(account, progress.all()));
    stop();
    user = null;
    result = words;
    closeAll();
    firebase.signOut(firebase.auth).catch(failed);
  }

  // The server could not say what the account holds, so the new ticks go without a count.
  function sendUncounted() {
    if (!arriving) return;
    arriving = null;
    send();
  }

  function send() {
    const account = mine();
    if (!account || deleting || deletingElsewhere(account) || saving || arriving) return;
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
      request = setDoc(record(user.uid), data, { merge: true });
    } else {
      const batch = writeBatch(firebase.db);
      for (const field of sync.FIELDS) {
        for (const wanted of [true, false]) {
          if (!ids(field, wanted).length) continue;
          batch.update(record(user.uid), { [field]: (wanted ? arrayUnion : arrayRemove)(...ids(field, wanted)) });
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
    stopListening = firebase.onSnapshot(record(owner), { includeMetadataChanges: true }, (snapshot) => {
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
          return;
        }
        if (arriving) {
          const saved = new Set(snapshot.data()?.unlocked);
          const added = arriving.filter((id) => !saved.has(id)).length;
          if (added) result += ` Added ${added} ${added === 1 ? "tick" : "ticks"} from this device.`;
          arriving = null;
          send();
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
    stop();
    current = refused = false;
    ready = true;
    const before = user;
    user = next;
    say(signInTrouble, "");
    let account = read();
    if (!user) {
      // This tab's own deletion ends the session itself and records what is left.
      if (!deleting) {
        // Firebase ended a session nothing here asked it to end, such as one whose
        // account was deleted while this device was away.
        if (leftSignedIn(account)) {
          write({ ...sync.away(account, progress.all()), lost: true });
          if (!deletingElsewhere(account)) result = "You are signed out. Your account may have been deleted elsewhere. Your ticks stay on this device.";
        }
        if (before) closeAll();
      }
    } else {
      deleting = false;
      if (before && before.uid !== user.uid) closeAll();
      if (leftSignedIn(account) && account.uid !== user.uid) account = sync.away(account, progress.all());
      if (!account) {
        write({ ...sync.first(user.uid, progress.all()), google: googleId(user) });
      } else {
        const resumed = sync.back(account, user.uid, window.GTA6.alsoTicks, googleId(user));
        write(resumed);
        // Someone else's ticks leave the screen before this person's saved ones arrive.
        if (account.uid !== user.uid) {
          for (const field of sync.FIELDS) progress.replace(field, sync.overlay([], resumed.pending[field]));
        }
      }
      result = "";
      if (asked) {
        asked = false;
        result = `Signed in as ${user.email}.`;
        const { pending } = read();
        arriving = Object.keys(pending.unlocked).filter((id) => pending.unlocked[id]);
        const focus = signInBox.open;
        if (focus) signInBox.close();
        render();
        if (focus) chip.focus();
      }
      listen();
      send();
    }
    render();
  }

  progress.listen((field, changed) => {
    result = "";
    const account = read();
    if (account) {
      Object.assign((account.since ?? account.pending)[field], changed);
      write(account);
      send();
    }
    if (loadFailed && leftSignedIn(account)) result = couldNotLoad();
    render();
  });

  function chooser(hint) {
    const provider = new firebase.GoogleAuthProvider();
    // Without this a shared device goes straight back into the last account used.
    provider.setCustomParameters({ prompt: "select_account", ...hint && { login_hint: hint } });
    return provider;
  }

  const CLOSED = ["auth/popup-closed-by-user", "auth/cancelled-popup-request", "auth/user-cancelled"];
  const trouble = (error) => (error.code === "auth/popup-blocked"
    ? `Google's sign-in window could not open. Allow pop-ups and try again, ${BROWSER}`
    : `Sign-in did not work. Try again, ${BROWSER}`);

  // Google's window must open straight from the press, or browsers block it.
  function signIn(report) {
    const before = user?.uid;
    const attempt = Symbol();
    asked = attempt;
    result = "";
    say(signInTrouble, "");
    render();
    firebase.signInWithPopup(firebase.auth, chooser()).then(({ user: next }) => {
      // Picking the account already signed in changes nothing, so nothing else says so.
      if (next.uid === before) {
        asked = false;
        tell(`Signed in as ${next.email}.`);
      }
    }, (error) => {
      // A second press cancels the first window; its answer must not end the second.
      if (asked === attempt) asked = false;
      if (!CLOSED.includes(error.code)) report(trouble(error));
    });
  }

  signInButton.addEventListener("click", () => {
    result = "";
    say(signInTrouble, loadFailed ? couldNotLoad() : "");
    open(signInBox, header);
    load();
    render();
  });

  google.addEventListener("click", () => {
    if (loadFailed) return;
    if (!ready) say(signInTrouble, "Sign-in is still loading. Press again in a moment.");
    else signIn((words) => say(signInTrouble, words));
  });

  chip.addEventListener("click", () => {
    if (!menu.hidden) return closeMenu();
    menu.hidden = false;
    chip.setAttribute("aria-expanded", "true");
    byId("open-account").focus();
  });
  document.addEventListener("click", (event) => {
    if (!menu.hidden && !byId("me").contains(event.target)) closeMenu();
  });
  byId("me").addEventListener("focusout", (event) => {
    // No new target means a press on something that takes no focus; the click above sees it.
    if (event.relatedTarget && !byId("me").contains(event.relatedTarget)) closeMenu();
  });
  byId("me").addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || menu.hidden) return;
    closeMenu();
    chip.focus();
  });

  byId("open-account").addEventListener("click", () => {
    open(accountBox, header);
    render();
  });
  byId("switch").addEventListener("click", () => {
    closeMenu();
    chip.focus();
    signIn(tell);
  });
  byId("sign-out").addEventListener("click", () => {
    leave(read() ?? unsaved(user), "Signed out. Your ticks stay on this device.");
    signInButton.focus();
  });

  clear.addEventListener("click", () => {
    if (condition().waits) return render();
    // The note goes first: ticks removed while it still named this account could be sent.
    leave(sync.cleared(read()), "Signed out. Stars and ticks are cleared from this device and still saved in your account.");
    for (const field of sync.FIELDS) progress.replace(field, new Set());
    render();
    signInButton.focus();
  });

  askDelete.addEventListener("click", () => {
    say(deleteTrouble, "");
    open(deleteBox, header);
  });

  function unreachable() {
    say(deleteTrouble, "Your account can't be reached, so nothing was deleted. Try again later.");
  }

  confirmDelete.addEventListener("click", () => {
    say(deleteTrouble, "");
    // A deletion queued while offline would be forgotten if the page closed first.
    if (!navigator.onLine || !current) return unreachable();
    const person = user;
    confirming = true;
    render();
    // Firebase removes an account only just after its owner has proved who they are.
    firebase.reauthenticateWithPopup(person, chooser(person.email)).then(() => {
      confirming = false;
      if (user?.uid !== person.uid) return render();
      if (!navigator.onLine) { unreachable(); return render(); }
      remove(person);
    }, (error) => {
      confirming = false;
      if (error.code === "auth/user-mismatch") {
        say(deleteTrouble, "That was a different account, so nothing was deleted.");
      } else if (!CLOSED.includes(error.code)) {
        say(deleteTrouble, `Google could not confirm it is you, so nothing was deleted. Allow pop-ups and try again, ${BROWSER}`);
      }
      render();
    });
  });

  // The record first: once the account entry is gone, nobody may touch its record.
  async function remove(person) {
    deleting = true;
    result = "";
    write({ ...read(), deleting: Date.now() });
    closeAll();
    chip.focus();
    render();
    try {
      await firebase.deleteDoc(record(person.uid));
    } catch {
      deleting = false;
      unstamp();
      send();
      return tell("Your account could not be deleted. Try again later.");
    }
    let words = "Your account is deleted. Your ticks stay on this device.";
    try {
      await firebase.deleteUser(person);
    } catch {
      words = "Your saved stars and ticks are deleted, but your name and email address are not. Sign in and delete your account again.";
    }
    const left = { ...unsaved(person), lost: true };
    deleting = false;
    // Deleting the account entry has already ended the session; if it failed, end it here.
    leave(left, words);
    signInButton.focus();
  }

  function unstamp() {
    const account = read();
    if (!account?.deleting) return;
    delete account.deleting;
    write(account);
  }
  // A deletion dies with its page, so other tabs must stop waiting for it.
  window.addEventListener("pagehide", () => { if (deleting) unstamp(); });

  for (const box of [signInBox, accountBox, deleteBox]) {
    // Escape: handled here so that every browser closes the box and returns focus alike.
    box.addEventListener("cancel", (event) => { event.preventDefault(); shut(box); });
    for (const button of box.querySelectorAll("[data-close]")) button.addEventListener("click", () => shut(box));
  }
  byId("note-close").addEventListener("click", () => {
    tell("");
    header().focus();
  });

  window.addEventListener("online", () => { refused = false; send(); render(); });
  window.addEventListener("offline", () => render());
  // Another tab changed the ticks or who is signed in.
  window.addEventListener("storage", () => {
    if (leftSignedIn(read())) load();
    render();
  });

  function couldNotLoad() {
    return `Sign-in could not load. Reload the page to try again, ${BROWSER} ${KEPT}`;
  }

  // Fetched only when someone asks to sign in, or this device was left signed in.
  async function load() {
    if (loading) return;
    loading = true;
    try {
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
    } catch {
      loadFailed = true;
      if (signInBox.open) say(signInTrouble, couldNotLoad());
      else result = couldNotLoad();
      render();
    }
  }

  document.body.classList.add("signs-in");
  byId("me").hidden = false;
  if (leftSignedIn(read())) load();
  render();
})();
