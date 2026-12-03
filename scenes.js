"use strict";

// The postcard pictures, drawn in code. The screen filter cards show the described
// effect; vehicle pictures are generic, with the kind judged from the name.
(() => {
  const SKIES = [["#4fc0dc", "#fff0b8"], ["#ff6f61", "#ffd86b"], ["#6a3f98", "#ff9a7b"],
    ["#ff9fb5", "#fff1c4"]];
  // Index into SHAPES; a vehicle not listed is a car.
  const KINDS = {
    "interstate-ambulance": 1, "mtl-pumper": 1, "speeder-700-gt": 2, "tuff-bmx": 3,
    "hauners-p-996-lazer": 4, "hauners-rhino-tank": 5, "nagasaki-sea-sparrow": 6,
    "inflatable-flamingo": 7, "maibatsu-boomazoom": 8, "brimstone-golfer": 9,
    "hvy-bulldozer": 10, "nagasaki-carbon-rs": 11, "maibatsu-sanchez": 11,
    "western-zombie-bobber": 11, "lapwing-mallard": 12, "airboat-09": 13,
  };
  const FLYING = [4, 6, 12];
  const AFLOAT = [2, 7, 13];
  const PAINT = { "mtl-pumper": "#c81e2e", "interstate-ambulance": "#f07b1a",
    "vapid-stanier-g2-taxi": "#ffd23e" };
  const PAINTS = ["#d2304f", "#ffd23e", "#7a3aa0", "#1667a8", "#f07b1a"];
  // [CSS filter on the drawing, overlay class in style.css]
  const EFFECTS = {
    "golden-hour": ["sepia(.8) saturate(2.4)", "bars"],
    "powdered-sugar": ["brightness(1.35) saturate(.25)", "dots"],
    pinhole: ["contrast(1.1)", "hole"],
    "neon-jungle": ["invert(1) saturate(4) contrast(1.3)", ""],
    yesteryear: ["grayscale(1) contrast(1.1)", "scan"],
    cataclysm: ["grayscale(.7) brightness(.7)", "smoke"],
    videotape: ["saturate(1.5) contrast(.9) blur(.6px)", "track"],
    "dark-mirror": ["grayscale(1) brightness(.32)", ""],
    migraine: ["blur(4px) saturate(1.6)", ""],
    dollhouse: ["saturate(2.2) contrast(1.1)", "pillar"],
    bubblegum: ["hue-rotate(250deg) saturate(1.6)", "dots"],
    fisheye: ["", "fish"],
    "faded-glory": ["saturate(.7) contrast(.9)", "scan"],
    hellscape: ["sepia(1) saturate(7) hue-rotate(-38deg) brightness(.8)", ""],
  };

  // Seeded by the cheat id, so a postcard looks the same on every visit.
  function random(seed) {
    let h = 7;
    for (const c of seed) h = (h * 31 + c.charCodeAt(0)) % 2147483647;
    return () => (h = (h * 16807) % 2147483647) / 2147483647;
  }

  const wheels = (a, b, r = 8) => [a, b].map((x) =>
    `<circle cx="${x}" cy="31" r="${r}" fill="#222"/><circle cx="${x}" cy="31" r="3" fill="#ddd"/>`).join("");

  const SHAPES = [
    (c) => `<path fill="${c}" d="M2 31c0-9 4-11 15-12C25 9 33 6 51 6c14 0 20 4 28 13 12 1 18 4 18 12z"/><path fill="#cdeefa" d="M27 18q8-8 20-8v8zM51 10q12 0 19 8H51z"/>`+wheels(24,76),
    (c) => `<path fill="${c}" d="M2 31V4h60v7h18l16 11v9z"/><path fill="#cdeefa" d="M66 15h12l8 7H66z"/><path fill="#fff" d="M8 12h46v5H8z"/>` + wheels(22,78),
    (c) => `<path fill="${c}" d="M2 22h94L82 37H16z"/><path fill="#fff" d="M38 22V8h22l12 14z"/>`,
    (c) => `<path fill="none" stroke="${c}" stroke-width="5" d="M20 31l16-18h24l18 18M36 13l12 18h-28M60 13l-6-9h10"/>` + wheels(20,78,10),
    (c) => `<path fill="${c}" d="M2 20L0 4h9l10 12h52c16 0 26 4 26 7s-10 6-26 6H20z"/><path fill="#fff" d="M38 22h26L44 38H32z"/><path fill="#cdeefa" d="M74 17q10 0 14 4H74z"/>`,
    (c) => `<path fill="${c}" d="M24 20V8h30v3h44v4H58v5h22q16 2 14 10-2 8-12 8H16Q4 38 4 29q0-8 10-9z"/><path fill="none" stroke="#222" stroke-width="3" stroke-dasharray="5 3" d="M14 34h70"/>`,
    (c) => `<path fill="${c}" d="M2 12h5l3 5h32q3-9 16-9 18 0 20 13-4 7-18 7H44L8 21z"/><path fill="#cdeefa" d="M62 11q12 1 13 10H60z"/><path fill="none" stroke="#333" stroke-width="3" d="M22 4h74M58 4v5M52 28v6M70 27v7M4 8v12"/><path fill="#fff" d="M40 33h46q-2 6-8 6H44q-5 0-4-6z"/>`,
    () => `<path fill="#ff7fa8" d="M14 28q0-10 14-10h44q14 0 18-8 4 22-14 27H28q-14 0-14-9z"/><path fill="none" stroke="#ff7fa8" stroke-width="8" stroke-linecap="round" d="M26 24Q10 10 20 2q8-5 12 3"/><path fill="#fff" d="M29 3l8 1-4 4z"/><path fill="#222" d="M33 8l5-4-1 8z"/><path fill="#ffc0d4" d="M34 22h34v5H34z"/>`,
    (c) => `<path fill="${c}" d="M22 25h52l4-21h6l-2 27H22z"/><path fill="#222" d="M26 8h6v12h18v5H26zM70 2h16v4H70z"/>` + wheels(32,74,6),
    (c) => `<path fill="${c}" d="M10 31V20h32v5h14v-5h24q8 2 8 11z"/><path fill="#fff" d="M14-4h64v5H14z"/><path fill="none" stroke="#333" stroke-width="3" d="M20 0v20M68 0l6 20"/><path fill="#222" d="M22 12h5v8h15v4H22z"/>` + wheels(24,74,7),
    () => `<path fill="#f2b21b" d="M12 21V0h28v10h28v11z"/><path fill="#cdeefa" d="M17 4h18v9H17z"/><path fill="none" stroke="#222" stroke-width="3" d="M60 24h26"/><path fill="#777" d="M84 8q10 14 4 30h8V8z"/><rect x="8" y="21" width="62" height="17" rx="8" fill="#333"/><path stroke="#999" stroke-width="4" stroke-dasharray="5 6" d="M16 30h48"/>`,
    (c) => `<path fill="${c}" d="M14 14l22-1q8-7 22-3l6 8-14 9H36z"/><path fill="none" stroke="#333" stroke-width="4" d="M22 30l16-8h18M62 2l16 28M58 4h9"/><path fill="#777" d="M38 22h18v11H40z"/>` + wheels(20,78,10),
    (c) => `<path fill="${c}" d="M2 20L0 6h8l9 10h60q12 1 12 6t-12 7H30z"/><path fill="#cdeefa" d="M46 16q7-8 19 0z"/><path fill="#fff" d="M36 20h30l-4 5H36z"/><path stroke="#333" stroke-width="3" d="M91 8v28M66 28v7M44 28v5"/><circle cx="66" cy="36" r="4" fill="#222"/>`,
    (c) => `<path fill="${c}" d="M4 28h92l-12 10H10z"/><circle cx="20" cy="10" r="17" fill="#fff6" stroke="#333" stroke-width="3"/><path stroke="#333" stroke-width="4" d="M20-5v30M20 10h24"/><path fill="#222" d="M50 2h5v13h15v5H50zM56 20h4v8h-4z"/>`];
  const palm = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path fill="none" stroke="#5b3a2e" stroke-width="5" d="M0 0q4-34-4-62"/>${[-150, -115, -75, -40, -5, 25].map((a) =>
    `<path fill="#1d7a55" d="M0 0q18-12 38 2-18-4-38-2z" transform="translate(-4 -62) rotate(${a})"/>`).join("")}</g>`;

  function towers(next, from, to, base) {
    let s = "";
    for (let x = from; x < to;) {
      const width = 12 + next() * 18;
      const height = 14 + next() * 40;
      s += `<path fill="#75579a" d="M${x | 0} ${base}v${-height | 0}h${width / 2 - 4 | 0}v-6h8v6h${width / 2 - 4 | 0}v${height | 0}z"/>`;
      x += width + 2;
    }
    return s;
  }

  const PIXELS = [
    "aaaaaaaaaaaaaaaaaaaa",
    "aaaaabaaaaaaayyyaaaa",
    "aaabbbbbaaaayyyyyaaa",
    "aabbatabbaaayyyyyaaa",
    "aabaataabaaaayyyaaaa",
    "aaaaatacccaacccacccc",
    "wwwwtwwwwwwwwwwwwwww",
    "wwwwtwwwwwwwwwwwwwww",
    "ssstsssssssssssssss",
    "sstttssssssssssssss",
  ];
  const PALETTE = { a: "#ff9a7b", b: "#1d7a55", y: "#fff2a8", t: "#5b3a2e", c: "#7d5a9c",
    w: "#2a9db5", s: "#f6dba0" };
  const pixels = () => PIXELS.map((row, y) => [...row].map((c, x) =>
    `<rect x="${x * 16}" y="${y * 15}" width="16.5" height="15.5" fill="${PALETTE[c]}"/>`).join("")).join("");

  const burst = ([x, y, r]) => {
    const points = Array.from({ length: 16 }, (_, i) => {
      const angle = i * Math.PI / 8;
      const reach = i % 2 ? r * 0.5 : r;
      return `${(x + reach * Math.cos(angle)).toFixed(1)} ${(y + reach * Math.sin(angle)).toFixed(1)}`;
    });
    return `<path fill="#ffb31a" stroke="#d9381e" stroke-width="4" d="M${points.join("L")}z"/>`;
  };

  let drawn = 0;

  function beach(id, category, W, H) {
    const next = random(id);
    const [top, bottom] = SKIES[category === "Screen filter" ? 1 : next() * 4 | 0];
    const gradient = `sky${drawn++}`;
    const sunX = (0.35 + next() * 0.5) * W;
    const sunY = W > 400 ? H * 0.36 : 34 + next() * 30;
    const sea = H * 0.62;
    const sand = H * 0.82;
    let s = `<defs><linearGradient id="${gradient}" x2="0" y2="1"><stop stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#${gradient})"/>`;
    if (category === "Environment") {
      s += [0, 32, 44, 32, 0].map((lift, i) =>
        `<circle cx="${40 + i * 60}" cy="${78 - lift}" r="14" fill="#fff6c9" opacity="${0.35 + i * 0.15}"/>`).join("");
    } else {
      s += `<circle cx="${sunX | 0}" cy="${sunY | 0}" r="${H * 0.17}" fill="#fff6c9"/>`;
    }
    s += towers(next, W * 0.3, W, sea)
      + `<rect y="${sea}" width="${W}" height="${H - sea}" fill="#2a9db5"/><path fill="none" stroke="#bfeaf0" stroke-width="2" stroke-dasharray="22 16" d="M0 ${sea + 9}h${W}M14 ${sea + 18}h${W}"/>`;
    if (category === "Combat") s += [[95, 50, 30], [170, 36, 22], [236, 62, 26]].map(burst).join("");
    if (category !== "Vehicle") {
      return s + `<path fill="#f6dba0" d="M0 ${sand}q${W / 2}-14 ${W} 4v${H}H0z"/>`
        + (W > 400 ? "" : palm(38, H * 0.93, 1.15)) + palm(W - 34, H * 0.97, 0.9);
    }
    const kind = KINDS[id] ?? 0;
    const paint = PAINTS[next() * 5 | 0];
    if (!AFLOAT.includes(kind)) {
      s += `<rect y="${sand - 8}" width="${W}" height="40" fill="#4a4750"/><path stroke="#ffd23e" stroke-width="3" stroke-dasharray="20 14" d="M0 ${sand + 10}h${W}"/>`;
    }
    const [x, y] = FLYING.includes(kind) ? [100, 26] : [90, AFLOAT.includes(kind) ? 64 : 60];
    return s + `<g transform="translate(${x} ${y}) scale(1.6)">${SHAPES[kind](kind === 5 ? "#5d6b3a" : PAINT[id] ?? paint)}</g>`;
  }

  function scene(id, category, W = 320, H = 150) {
    let s = id === "pixel-art" ? pixels() : beach(id, category, W, H);
    if (id === "fast-forward") {
      // Each echo needs its own gradient id, or the copies would repeat one.
      s = [1, 0.5, 0.33, 0.25].map((opacity, i) =>
        `<g transform="translate(${-10 * i} 0)" opacity="${opacity}">${s.replace(/sky(\d+)/g, `sky$1-${i}`)}</g>`).join("");
    }
    const [filter, overlay] = EFFECTS[id] ?? ["", ""];
    const flip = id === "dark-mirror" ? ";transform:rotate(180deg)" : "";
    const box = document.createElement("div");
    box.className = `scene ${overlay}`.trim();
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" style="filter:${filter || "none"}${flip}">${s}</svg>`;
    return box;
  }

  // The banner keeps the sea and sand in view however wide the header is cut.
  function banner() {
    const svg = scene("lead", "Player", 1000, 200).firstChild;
    svg.setAttribute("preserveAspectRatio", "xMidYMax slice");
    return svg;
  }

  window.GTA6.scene = scene;
  window.GTA6.banner = banner;
})();
