// The drawn nameplates (#1837): id, name, quality, moving layers and strip.
// Each picture is public/looks/<id>.svg in the web app; the words are in
// ./flair-words.
import { drawnFlair } from "./flair-item";

export const DRAWN_PLATES = drawnFlair("nameplate", [
	["plate-dustbowl", "Dustbowl Mesa", "Common", [], "#d29a62"],
	["plate-sandvich", "Heavy Sandvich", "Common", [], "#cf7d6c"],
	["plate-sniper", "Sniper's Jar", "Common", [], "#c2a267"],
	["plate-medic-call", "Medic Call", "Common", [], "#b9675f"],
	["plate-scout", "Scout's Bonk Can", "Common", [], "#d99a56"],
	["plate-demoman", "Demoman Stickies", "Common", [], "#8c9c78"],
	["plate-2fort", "2Fort Intel", "Uncommon", [], "#8fa9bd"],
	["plate-gravelpit", "Gravel Pit C", "Uncommon", [], "#b3a084"],
	["plate-crate", "Mann Co. Crate", "Uncommon", [], "#7fa79c"],
	["plate-degroot", "Degroot Arrows", "Uncommon", [], "#a3adb8"],
	["plate-hats", "Hat Stack", "Uncommon", [], "#9c86b8"],
	["plate-upward", "Upward Launch", "Uncommon", [], "#9fbcb6"],
	["plate-badwater", "Badwater Cart", "Rare", ["glow 1.6s"], "#cdb48c"],
	["plate-harvest", "Harvest Pumpkin", "Rare", ["flicker 5s"], "#76809f"],
	["plate-viaduct", "Viaduct Snow", "Rare", ["fall 5s"], "#9db3cc"],
	["plate-spycrab", "Spycrab", "Rare", ["swing 1.8s 0s 93.75% 92%"], "#cbb892"],
	[
		"plate-pyro",
		"Pyroland Lolly",
		"Rare",
		["spin 7s 0s 93.75% 37.5%"],
		"#dba3c4",
	],
	["plate-soldier", "Soldier Rocket", "Rare", ["fly 8s"], "#a3a47e"],
	[
		"plate-engineer",
		"Engineer's Sentry",
		"Epic",
		["pass 3s -1s", "swing 3s 0s 94.5% 42%", "flash 2s 0s 87.3% 38%"],
		"#7f9fc4",
	],
	[
		"plate-manor",
		"Mann Manor Ghost",
		"Epic",
		["flicker 5s", "fly 11s -2s", "pass 14s -7s"],
		"#8f82ac",
	],
	[
		"plate-medic",
		"Medic Uber",
		"Epic",
		["rise 5s", "fly 12s", "beat 1.8s"],
		"#93bbae",
	],
	[
		"plate-teleporter",
		"Teleporter Bread",
		"Epic",
		["ring 2.4s 0s 93.75% 80%", "hop 3s", "rise 2.6s -1s"],
		"#a39aa8",
	],
	[
		"plate-australium",
		"Australium Pan",
		"Legendary",
		[
			"pass 7s",
			"ring 3s 0s 92.8% 42.5%",
			"swing 1.5s 0s 99% 92%",
			"twinkle 1.7s 0s 97% 22%",
		],
		"#d0b05c",
	],
	[
		"plate-robots",
		"Robot Tank",
		"Legendary",
		["pass 18s", "fall 4.5s", "bob 2.4s", "glow 1.5s"],
		"#b59c8c",
	],
]);
