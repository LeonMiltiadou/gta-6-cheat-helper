"use strict";

(() => {
  const { cheats, ranks, path, pages, arrowGroups, arrowWords, includes, alsoTicks, scene, banner, sync }
    = window.GTA6;

  const CATEGORIES = [
    ["Player", "Player", "#1667a8"],
    ["Combat", "Combat", "#c22a2a"],
    ["Vehicle", "Vehicles", "#16794f"],
    ["Environment", "World", "#8a5a12"],
    ["Screen filter", "Screen filters", "#7a3aa0"],
  ];
  const colour = new Map(CATEGORIES.map(([category, , c]) => [category, c]));
  const ROTATION = { up: 0, right: 90, down: 180, left: 270 };
  const LOOK_ONLY = "It changes only how the game looks.";

  const byId = new Map(cheats.map((cheat) => [cheat.id, cheat]));
  const rated = new Map(ranks.map(([id, fun, useful, words], i) =>
    [id, { place: i + 1, fun, useful, words }]));
  // Equal scores keep the order of the full ranking.
  const ORDERS = [
    { id: "both", label: "Fun and useful", key: (r) => r.place },
    { id: "fun", label: "Fun", key: (r) => r.place - 100 * r.fun },
    { id: "useful", label: "Useful", key: (r) => r.place - 100 * r.useful },
  ];

  const list = document.getElementById("cheats");
  const stops = document.getElementById("path");
  const route = document.getElementById("route");
  const filterBar = document.getElementById("filters");
  const orderBar = document.getElementById("by");
  const status = document.getElementById("status");
  const undo = document.getElementById("undo");
  const storageWarning = document.getElementById("storage-warning");
  const viewLinks = [...document.querySelectorAll("[data-view]")];
  // Opened from disk there is one file and no second address to go to.
  const served = /^https?:$/.test(location.protocol);
  const viewHere = () => served && location.pathname === pages.cheats.address ? "cheats" : "path";

  function load(key) {
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      return new Set(Array.isArray(saved) ? saved : []);
    } catch {
      storageWarning.hidden = false;
      return new Set();
    }
  }

  function save(key, ids) {
    try {
      localStorage.setItem(key, JSON.stringify([...ids]));
    } catch {
      storageWarning.hidden = false;
    }
  }

  const favourites = load("gta6-favourites");
  const unlocked = load("gta6-unlocked");
  const sets = { favourites, unlocked };
  let listener = () => {};

  // Every change made here is stored on the device first, then passed on.
  function keep(field, changed) {
    save(`gta6-${field}`, sets[field]);
    listener(field, changed);
  }

  const filters = [
    { id: "all", label: "All", test: () => true },
    { id: "favourites", label: "★ Favourites", test: (c) => favourites.has(c.id),
      empty: "No favourites yet. Press a cheat's star to add it." },
    { id: "unlocked", label: "Unlocked", test: (c) => unlocked.has(c.id),
      empty: "Nothing ticked yet. Tick Unlocked on a cheat to list it here." },
    ...CATEGORIES.map(([category, label]) =>
      ({ id: category, label, test: (c) => c.category === category })),
  ];

  let view = viewHere();
  let active = filters[0];
  let order = ORDERS[0];
  // The ticks as they were before the last press, kept for Undo.
  let before = null;
  let pressed = null;
  let said = "";

  function element(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    Object.assign(node, props);
    node.append(...children);
    return node;
  }

  const hiddenText = (text) => element("span", { className: "hidden-text" }, text);

  function icon(className, viewBox, shape, rotation) {
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", className);
    svg.setAttribute("viewBox", viewBox);
    svg.setAttribute("aria-hidden", "true");
    const node = document.createElementNS(NS, "path");
    node.setAttribute("d", shape);
    if (rotation !== undefined) node.setAttribute("transform", `rotate(${rotation} 10 10)`);
    svg.append(node);
    return svg;
  }

  function arrows(code) {
    return element("div", { className: "arrows" },
      hiddenText(arrowWords(code)),
      ...arrowGroups(code).map((group) => element("span", { className: "group" },
        ...group.map((direction) =>
          icon("arrow", "0 0 20 20", "M10 2l7 8h-4.4v8H7.4v-8H3z", ROTATION[direction])))));
  }

  function score(cheat) {
    const { place, fun, useful } = rated.get(cheat.id);
    const number = element("span", { textContent: place });
    const bar = (label, value) => {
      const blocks = element("i");
      blocks.style.setProperty("--v", value);
      return element("span", { className: "score" },
        `${label} ${value}`, hiddenText(" out of 5"), blocks);
    };
    return element("p", { className: "scores" },
      element("b", { className: "rank" }, "No. ", number), " ",
      bar("Fun", fun), " ", bar("Useful", useful));
  }

  function names(ids) {
    return ids.length > 3 ? `${ids.length} cheats` : ids.map((id) => byId.get(id).name).join(" and ");
  }

  function linked(id) {
    const ids = includes(id);
    if (!ids.length) return [];
    // Only the Lazer includes more than a running total holds.
    const what = ids.length > 3 ? `the ${ids.length} challenge list cheats` : names(ids);
    return [element("p", { className: "also" }, `Also ticks ${what}.`)];
  }

  function tickBox(cheat, ...label) {
    const box = element("input", { type: "checkbox" });
    box.dataset.id = cheat.id;
    box.addEventListener("change", () => tick(cheat.id, box));
    return element("label", { className: "tick" }, box, ...label);
  }

  // A tick fills in what it includes; unticking changes only the one cheat.
  function tick(id, box) {
    before = new Set(unlocked);
    pressed = id;
    said = "";
    if (box.checked) {
      const filled = alsoTicks(id).filter((other) => !unlocked.has(other));
      for (const other of [id, ...filled]) unlocked.add(other);
      if (filled.length) said = ` Also ticked ${names(filled)}.`;
    } else {
      unlocked.delete(id);
    }
    keep("unlocked", sync.changes(before, unlocked));
    update(box);
  }

  function card(cheat) {
    const star = element("button", { type: "button", className: "star" },
      icon("", "0 0 22 22", "M11 3.5l2.2 4.6 5 .7-3.6 3.5.9 5L11 14.9l-4.5 2.4.9-5L3.8 8.8l5-.7z"));
    star.setAttribute("aria-label", `Favourite ${cheat.name}`);
    star.addEventListener("click", () => {
      if (favourites.has(cheat.id)) favourites.delete(cheat.id);
      else favourites.add(cheat.id);
      keep("favourites", { [cheat.id]: favourites.has(cheat.id) });
      said = "";
      update(star);
    });

    const mark = element("span", { className: "mark" }, "Unlocked");
    mark.setAttribute("aria-hidden", "true");
    const scores = score(cheat);
    const node = element("li", { className: "cheat", tabIndex: -1 },
      scene(cheat.id, cheat.category), mark, star,
      element("div", { className: "info" },
        element("h2", {}, cheat.name),
        element("p", {}, `${cheat.effect} ${rated.get(cheat.id).words ?? LOOK_ONLY}`),
        scores,
        element("p", {}, `Unlock: ${cheat.unlock}`),
        ...linked(cheat.id)),
      arrows(cheat.code),
      element("div", { className: "more" },
        tickBox(cheat, "Unlocked", hiddenText(`: ${cheat.name}`))));
    node.dataset.id = cheat.id;
    node.style.setProperty("--c", colour.get(cheat.category));
    return { cheat, node, star, mark, number: scores.querySelector(".rank span") };
  }

  // A vehicle's published effect only says that it spawns, so show what the vehicle is.
  function gets(cheat) {
    const { words } = rated.get(cheat.id);
    if (!words) return cheat.effect;
    return cheat.category === "Vehicle" ? words : `${cheat.effect} ${words}`;
  }

  function stop([title, act, five, runs, feeds], index) {
    const ids = runs.flatMap((run) => run[2]);
    const best = ids.map((id) => byId.get(id))
      .sort((a, b) => rated.get(a.id).place - rated.get(b.id).place)[0];
    const say = element("div", { className: "say" },
      element("p", { className: "stamp" },
        element("span", {}, "Stop"), " ", element("b", {}, `${index + 1}`)),
      element("h2", {}, title),
      element("p", { className: "best" }, "Best reward: ", element("b", {}, best.name),
        `, number ${rated.get(best.id).place} of ${cheats.length}.`),
      element("p", {}, act),
      ...(five ? [element("p", {}, `First five on the list: ${five}.`)] : []),
      ...feeds.map(([later, challenges]) =>
        element("p", { className: "feed" }, `Can also count in stop ${later}: ${challenges}.`)),
      element("div", { className: "picture" }, scene(best.id, best.category)));

    const rows = (id) => {
      const cheat = byId.get(id);
      const go = element("button", { type: "button", className: "go" },
        "Code", hiddenText(` for ${cheat.name}`));
      go.addEventListener("click", () => showCode(id));
      return element("li", {},
        tickBox(cheat, element("b", {}, cheat.name)),
        go,
        element("div", { className: "about" },
          element("p", {}, gets(cheat)),
          element("p", {}, `Unlock: ${cheat.unlock}`),
          score(cheat),
          ...linked(id)));
    };

    const node = element("li", { className: "stop", tabIndex: -1 }, say,
      element("div", { className: "runs" }, ...runs.map(([kind, label, members]) =>
        element("div", { className: kind ? "run total" : "run" },
          ...(label ? [element("p", { className: "label" },
            `${kind ? "One running total: " : ""}${label}`)] : []),
          element("ul", {}, ...members.map(rows))))));

    const jump = element("button", { type: "button" }, `${index + 1}`);
    jump.setAttribute("aria-label", `Stop ${index + 1}, ${title}`);
    jump.addEventListener("click", () => reveal(node));
    return { title, ids, node, jump };
  }

  const cards = cheats.map(card);
  const stages = path.map(stop);
  list.append(...cards.map((c) => c.node));
  stops.append(...stages.map((s) => s.node));
  route.append(...stages.map((s) => s.jump));

  function choice(bar, label, choose) {
    const button = element("button", { type: "button" }, label);
    button.addEventListener("click", () => {
      choose();
      said = "";
      update();
    });
    bar.append(button);
    return button;
  }

  const filterButtons = filters.map((filter) =>
    ({ filter, button: choice(filterBar, filter.label, () => { active = filter; }) }));
  const orderButtons = ORDERS.map((option) =>
    ({ option, button: choice(orderBar, option.label, () => { order = option; }) }));
  // The query stays: the local sign-in trial is switched on by it.
  function go(next) {
    if (served && next !== view) history.pushState(null, "", pages[next].address + location.search);
    view = next;
    said = "";
  }
  for (const link of viewLinks) {
    if (!served) link.setAttribute("href", "");
    link.addEventListener("click", (event) => {
      // A press meant to open a new tab or window is left to the browser.
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      go(link.dataset.view);
      update();
    });
  }
  window.addEventListener("popstate", () => {
    view = viewHere();
    said = "";
    update();
  });

  function reveal(node) {
    node.scrollIntoView();
    node.focus({ preventScroll: true });
  }

  function showCode(id) {
    go("cheats");
    active = filters[0];
    update();
    reveal(cards.find((c) => c.cheat.id === id).node);
  }

  undo.addEventListener("click", () => {
    const changed = sync.changes(unlocked, before);
    unlocked.clear();
    for (const id of before) unlocked.add(id);
    keep("unlocked", changed);
    before = null;
    said = " The last tick was undone.";
    update();
    // The Undo button is gone now; keep keyboard users at the tick it took back.
    const shownIn = view === "path" ? stops : list;
    const box = shownIn.querySelector(`input[data-id="${pressed}"]`);
    if (box.closest("[hidden]")) viewLinks.find((link) => link.dataset.view === view).focus();
    else box.focus({ preventScroll: true });
  });

  function update(changed) {
    const onPath = view === "path";
    const sorted = [...cards].sort((a, b) =>
      order.key(rated.get(a.cheat.id)) - order.key(rated.get(b.cheat.id)));
    const focusedAt = sorted.findIndex((c) => c.node.contains(changed));
    let shown = 0;
    sorted.forEach(({ cheat, node, star, mark, number }, i) => {
      // Moving a node drops its focus, so move only the ones that are out of place.
      if (list.children[i] !== node) list.insertBefore(node, list.children[i]);
      number.textContent = i + 1;
      star.setAttribute("aria-pressed", favourites.has(cheat.id));
      mark.hidden = !unlocked.has(cheat.id);
      node.hidden = !active.test(cheat);
      if (!node.hidden) shown += 1;
    });
    for (const box of document.querySelectorAll("input[data-id]")) {
      box.checked = unlocked.has(box.dataset.id);
    }

    const done = stages.map((s) => s.ids.every((id) => unlocked.has(id)));
    const next = done.indexOf(false);
    stages.forEach(({ node, jump }, i) => {
      node.classList.toggle("done", done[i]);
      node.classList.toggle("next", i === next);
      jump.className = done[i] ? "done" : i === next ? "next" : "";
    });

    for (const link of viewLinks) {
      if (link.dataset.view === view) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    document.title = pages[view].title;
    for (const { filter, button } of filterButtons) {
      button.textContent = `${filter.label} ${cheats.filter(filter.test).length}`;
      button.setAttribute("aria-pressed", filter === active);
    }
    for (const { option, button } of orderButtons) button.setAttribute("aria-pressed", option === order);

    route.hidden = stops.hidden = !onPath;
    filterBar.hidden = orderBar.hidden = list.hidden = onPath;
    undo.hidden = !before;

    let line;
    if (onPath) {
      const count = cheats.filter((c) => unlocked.has(c.id)).length;
      const ahead = next < 0 ? "Every stop is done." : `Next is stop ${next + 1}: ${stages[next].title}.`;
      line = `${count} of ${cheats.length} unlocked. ${ahead}`;
    } else {
      line = shown ? `Showing ${shown} of ${cheats.length} cheats.` : active.empty;
    }
    status.textContent = line + said;

    // Unticking inside Favourites or Unlocked hides the focused control; keep keyboard users in the list.
    if (focusedAt >= 0 && sorted[focusedAt].node.hidden) {
      const near = sorted.slice(focusedAt + 1).find((c) => !c.node.hidden)
        ?? sorted.slice(0, focusedAt).findLast((c) => !c.node.hidden);
      const target = near
        ? near.node.querySelector(changed.matches(".star") ? ".star" : "input")
        : filterButtons.find((b) => b.filter === active).button;
      target.focus();
    }
  }

  // Ids that changed somewhere other than this tab take over from what it shows.
  function adopt(field, ids) {
    if (!Object.keys(sync.changes(sets[field], ids)).length) return false;
    sets[field].clear();
    for (const id of ids) sets[field].add(id);
    // Undo would take back what happened elsewhere along with the last press.
    if (field === "unlocked") before = null;
    said = "";
    update();
    return true;
  }

  // Without this the next press here would store over what another open tab ticked.
  window.addEventListener("storage", (event) => {
    for (const field of sync.FIELDS) {
      const key = `gta6-${field}`;
      // A null key means the other tab emptied storage.
      if (event.key === key || event.key === null) adopt(field, load(key));
    }
  });

  window.GTA6.progress = {
    all: () => sets,
    listen: (next) => { listener = next; },
    // The ids an account holds replace this device's.
    replace(field, ids) {
      if (adopt(field, ids)) save(`gta6-${field}`, sets[field]);
    },
  };

  document.getElementById("lead").prepend(banner());
  document.getElementById("views").hidden = false;
  document.querySelector(".plain")?.remove();
  update();
})();
