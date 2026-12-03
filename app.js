"use strict";

(() => {
  const { readOn, sources, cheats } = window.GTA6;

  const CATEGORIES = [
    ["Player", "Player"],
    ["Combat", "Combat"],
    ["Vehicle", "Vehicles"],
    ["Environment", "World"],
    ["Screen filter", "Screen filters"],
  ];
  const categoryLabel = new Map(CATEGORIES);
  const EXTRA_WORDS = { "250-000": "money cash" };
  const ROTATION = { up: 0, right: 90, down: 180, left: 270 };
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July",
    "August", "September", "October", "November", "December"];

  const search = document.getElementById("search");
  const list = document.getElementById("cheats");
  const status = document.getElementById("status");
  const storageWarning = document.getElementById("storage-warning");

  // Parsed by hand: Date would shift a bare day across time zones.
  function longDate(iso) {
    const [year, month, day] = iso.split("-").map(Number);
    return `${day} ${MONTHS[month - 1]} ${year}`;
  }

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

  const filters = [
    { id: "all", label: "All", test: () => true },
    { id: "favourites", label: "★ Favourites", test: (c) => favourites.has(c.id),
      empty: "No favourites yet. Press a cheat's star to add it." },
    { id: "unlocked", label: "Unlocked", test: (c) => unlocked.has(c.id),
      empty: "Nothing ticked yet. Tick Unlocked on a cheat to list it here." },
    ...CATEGORIES.map(([category, label]) =>
      ({ id: category, label, test: (c) => c.category === category })),
    { id: "guides", label: "3+ guides", test: (c) => c.sources.length >= 3 },
  ];
  let active = filters[0];

  function element(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    Object.assign(node, props);
    node.append(...children);
    return node;
  }

  function icon(className, viewBox, path, rotation) {
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", className);
    svg.setAttribute("viewBox", viewBox);
    svg.setAttribute("aria-hidden", "true");
    const shape = document.createElementNS(NS, "path");
    shape.setAttribute("d", path);
    if (rotation !== undefined) shape.setAttribute("transform", `rotate(${rotation} 10 10)`);
    svg.append(shape);
    return svg;
  }

  function arrows(code) {
    const groups = [];
    for (let i = 0; i < code.length; i += 4) groups.push(code.slice(i, i + 4));
    return element("div", { className: "arrows" },
      element("span", { className: "hidden-text" },
        `Arrows: ${groups.map((group) => group.join(", ")).join("; ")}.`),
      ...groups.map((group) => element("span", { className: "group" },
        ...group.map((direction) =>
          icon("arrow", "0 0 20 20", "M10 16.4V4M4.4 9.6L10 4l5.6 5.6", ROTATION[direction])))));
  }

  function guideLink(id) {
    const { name, url, updated } = sources[id];
    return [
      element("a", { href: url, target: "_blank", rel: "noopener noreferrer" }, name),
      `, updated ${longDate(updated)}`,
    ];
  }

  function toggle(set, key, id, on) {
    if (on) set.add(id);
    else set.delete(id);
    save(key, set);
  }

  function card(cheat) {
    const star = element("button", { type: "button", className: "star" },
      icon("", "0 0 22 22",
        "M11 1.5l2.9 6.1 6.6.9-4.8 4.6 1.2 6.6L11 16.5l-5.9 3.2 1.2-6.6L1.5 8.5l6.6-.9z"));
    star.firstChild.setAttribute("width", "24");
    star.firstChild.setAttribute("height", "24");
    star.setAttribute("aria-label", `Favourite ${cheat.name}`);
    star.setAttribute("aria-pressed", favourites.has(cheat.id));
    star.addEventListener("click", () => {
      const on = !favourites.has(cheat.id);
      toggle(favourites, "gta6-favourites", cheat.id, on);
      star.setAttribute("aria-pressed", on);
      update(star);
    });

    const box = element("input", { type: "checkbox", checked: unlocked.has(cheat.id) });
    box.addEventListener("change", () => {
      toggle(unlocked, "gta6-unlocked", cheat.id, box.checked);
      update(box);
    });

    const count = cheat.sources.length;
    const more = element("div", { className: "more" },
      element("label", { className: "unlocked" }, box, "Unlocked",
        element("span", { className: "hidden-text" }, `: ${cheat.name}`)),
      element("details", {},
        element("summary", {}, `In ${count} guides`),
        element("ul", {},
          ...cheat.sources.map((id) => element("li", {}, ...guideLink(id))))));

    for (const [id, code] of Object.entries(cheat.printedDifferently ?? {})) {
      more.append(element("details", {},
        element("summary", {}, `${sources[id].name} prints this one differently`),
        arrows(code),
        element("p", { className: "muted" },
          "The arrows at the top are the ones the other guides share. This version is from ",
          ...guideLink(id), ".")));
    }
    if (cheat.unlockNote) more.append(element("p", { className: "note" }, cheat.unlockNote));

    const node = element("li", { className: "cheat" },
      star,
      element("div", { className: "info" },
        element("h2", {}, cheat.name),
        element("p", { className: "muted" }, cheat.effect),
        element("p", { className: "muted" }, `Unlock: ${cheat.unlock}`)),
      arrows(cheat.code),
      more);

    const text = [cheat.name, cheat.effect, cheat.category, categoryLabel.get(cheat.category),
      cheat.unlock, EXTRA_WORDS[cheat.id] ?? ""].join(" ").toLowerCase();
    return { cheat, node, text };
  }

  const cards = cheats.map(card);
  list.append(...cards.map((c) => c.node));

  const buttons = filters.map((filter) => {
    const button = element("button", { type: "button" });
    button.addEventListener("click", () => {
      active = filter;
      update();
    });
    return { filter, button };
  });
  document.getElementById("filters").append(...buttons.map((b) => b.button));

  function update(changed) {
    const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
    const focusedAt = cards.findIndex((c) => c.node.contains(changed));
    let shown = 0;
    for (const { cheat, node, text } of cards) {
      node.hidden = !(active.test(cheat) && words.every((word) => text.includes(word)));
      if (!node.hidden) shown += 1;
    }

    for (const { filter, button } of buttons) {
      button.textContent = `${filter.label} ${cheats.filter(filter.test).length}`;
      button.setAttribute("aria-pressed", filter === active);
    }

    if (shown) status.textContent = `Showing ${shown} of ${cheats.length} cheats`;
    else if (!words.length && active.empty) status.textContent = active.empty;
    else status.textContent = "No published cheat matches this search.";

    // Unticking inside Favourites or Unlocked hides the focused control; keep keyboard users in the list.
    if (focusedAt >= 0 && cards[focusedAt].node.hidden) {
      const next = cards.slice(focusedAt + 1).find((c) => !c.node.hidden)
        ?? cards.slice(0, focusedAt).findLast((c) => !c.node.hidden);
      const target = next
        ? next.node.querySelector(changed.matches(".star") ? ".star" : "input")
        : buttons.find((b) => b.filter === active).button;
      target.focus();
    }
  }

  document.getElementById("checked").textContent =
    `${cheats.length} codes, checked ${longDate(readOn)}`;
  search.addEventListener("input", () => update());
  update();
})();
