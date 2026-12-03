"use strict";

// A stop is [name, what to do, first five challenges, [[kind, label, cheat ids]],
// [[later stop, challenges that can also count]]].
// kind 1: one running total, smallest target first. kind 2: the same, for a challenge
// list of 10. kind 0: separate targets.
// The story is first because it opens every cheat, and the Lazer last because it needs
// every list. The stops between follow the ranking: each takes the place of its best cheat.
window.GTA6.path = [
["Finish the story","After the credits, look in Progress, then Cheats. Every other cheat needs this stop, so ticking one ticks these four. Keep Jason and Lucia together from here on: it moves stop 12.","",[[0,"",["attack-force","unlimited-focus","250-000","cycle-weather"]]],[]],
["Shooting ranges","Go for gold each time. A gold medal also counts as silver and bronze.","",[[1,"range medals",["max-ammo","infinite-ammo","no-reload"]]],[[3,"Marksman, Pro Marksman"]]],
["Fishing and hunting","Fish with every lure. Each catch moves Fisheye.","Alligator Kills, Big Fish, Marksman, Catch of the Day, Zoologist",[[2,"survival challenges",["airboat-09","hauners-rhino-tank"]],[0,"",["fisheye"]]],[]],
["Exploring","Examine each new vehicle you pass. It can count for a cheat and for Encyclopedia.","WAiNK Locations, Skyscrapers, Collectible Cards, Encyclopedia, Underwater Discoveries",[[2,"exploration challenges",["nagasaki-sea-sparrow","nagasaki-carbon-rs"]],[0,"Discoveries",["hvy-bulldozer","neon-jungle","mtl-pumper","interstate-ambulance","yesteryear","cataclysm"]]],[[6,"Vehicle Discovery"],[13,"Collectible Cards"]]],
["Grenades and molotovs","Throw grenades where enemies stand beside vehicles. Then switch to molotovs.","",[[1,"enemies hit by explosions",["exploding-balls","explosive-shotgun"]],[0,"One grenade can count for these too",["all-explosive-weapons","hauners-h-at"]],[0,"One molotov can count for both",["incendiary-ammo","exploding-bottles"]]],[[8,"Explosive Combat, High Explosive, Incendiary"]]],
["Races and jumps","Race at the three named tracks. Rally Winner uses the same three.","Vehicle Discovery, Wheelie, Winning Streak, Throttled, Drawbridge Jump",[[2,"vehicle challenges",["lapwing-mallard","progen-emerus"]],[0,"",["unlimited-nitrous","no-fall-damage","repair-vehicle","parachute"]]],[]],
["Shopping","Buy alcohol at liquor stores. It can count for Grocery Shopper too.","Vehicle Modder, Grocery Shopper, Well Armed, Well Groomed, Stylishly Armed",[[2,"shopping challenges",["maibatsu-boomazoom","truffade-thrax"]],[0,"",["drunk"]]],[]],
["Combat challenges","Finish any five, then the other five.","Speed Kills, Melee Combat, Explosive Combat, Headshots, Drive-Bys",[[2,"combat challenges",["speeder-700-gt","bravado-banshee"]],[0,"",["vehicle-force"]]],[]],
["Fitness","Work out each day, and meditate between workouts.","Gym Member, Foot Travel, Pro Cyclist, Pro Swimmer, Balanced Workout",[[2,"fitness challenges",["tuff-bmx","65-vapid-dominator"]],[0,"",["body-armor","fast-forward"]]],[]],
["Criminal challenges","Finish any five, then the other five. Rob the stores as a pair, and sell the vehicles you steal.","Mugging, Stick Ups, Carjacking, Mugging Spree, Cop Car Theft",[[2,"criminal challenges",["maibatsu-sanchez","western-zombie-bobber"]],[0,"Carjacking Pro's sales can count here",["dark-mirror"]]],[[11,"Cop Car Theft, Cop Weapon Theft, Cop Tow"],[12,"Stick Ups, Stick Up Spree"]]],
["Police chases","Steal a cop vehicle, reach 3 stars, then lose them. One chase can move three counts.","",[[1,"3-star escapes",["raise-heat-level","raise-wanted-level"]],[0,"",["hellscape","migraine"]]],[]],
["Bring your partner","Rob stores, clear gang operations and do activities as a pair.","",[[0,"These can overlap: time together can pass while you do the rest",["golden-hour","videotape","faded-glory","dollhouse","pinhole"]]],[]],
["Collecting","Pick up watches, cards and collectibles while you travel.","",[[1,"watches found",["move-time-forward","pause-time-of-day"]],[0,"",["inflatable-flamingo","pixel-art","bubblegum","powdered-sugar"]]],[]],
["Sports","Finish any five, then the other five.","Basketball Rookie, Golf Rookie, Basketball Streak, Pool Streak, Basketball Tour",[[2,"sports challenges",["vapid-stanier-g2-taxi","brimstone-golfer"]]],[]],
["All 80 challenges","This one arrives when all eight challenge lists are finished.","",[[0,"",["hauners-p-996-lazer"]]],[]]];

// A larger target in a running total includes the smaller ones, the Lazer needs both
// cheats of every challenge list, and no cheat works before the story is finished.
(() => {
  const { path } = window.GTA6;
  const story = path[0][3][0][2];
  const smaller = {};
  for (const stop of path) {
    for (const [kind, , ids] of stop[3]) {
      if (!kind) continue;
      ids.forEach((id, i) => { smaller[id] = ids.slice(0, i).reverse(); });
      if (kind === 2) (smaller["hauners-p-996-lazer"] ??= []).push(...ids);
    }
  }
  // The cheats a tick fills in because its own target includes theirs.
  window.GTA6.includes = (id) => smaller[id] ?? [];
  window.GTA6.alsoTicks = (id) =>
    [...new Set([...window.GTA6.includes(id), ...story])].filter((other) => other !== id);
})();
