"use strict";

// The page's two addresses. site.js publishes a file for each and app.js switches between
// them, so both read these.
window.GTA6.pages = {
  path: {
    address: "/",
    file: "index.html",
    title: "How to unlock all 61 GTA 6 cheats",
    description: "A 15-stop unlock path for all 61 GTA 6 cheats: what to do at each stop, "
      + "every unlock challenge, and ticks to keep your place.",
  },
  cheats: {
    address: "/cheat-codes",
    file: "cheat-codes.html",
    title: "GTA 6 cheat codes: all 61 for PS5 and Xbox",
    description: "All 61 GTA 6 cheat codes for PS5 and Xbox, best first: what each one does, "
      + "how to unlock it and the arrows to press.",
  },
};

window.GTA6.arrowGroups = (code) =>
  Array.from({ length: Math.ceil(code.length / 4) }, (_, i) => code.slice(i * 4, i * 4 + 4));
window.GTA6.arrowWords = (code) =>
  `Arrows: ${window.GTA6.arrowGroups(code).map((group) => group.join(", ")).join("; ")}.`;
