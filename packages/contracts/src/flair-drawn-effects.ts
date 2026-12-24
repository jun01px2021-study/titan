// The drawn profile effects (#1837): id, name, quality, its small pictures.
// Each picture is public/looks/<id>.svg in the web app; the words are in
// ./flair-words.
import { drawnFlair } from "./flair-item";

export const DRAWN_EFFECTS = drawnFlair("effect", [
	["effect-soldier", "Rocket Rain", "Common", ["dive 3.5s 6 30"]],
	["effect-medic", "Dove Release", "Common", ["cross 9s 6 32"]],
	["effect-duck", "Duck Season", "Common", ["peek 7s 5 34"]],
	["effect-mackerel", "Holy Mackerel", "Common", ["arc 4.5s 4 36"]],
	["effect-tumbleweed", "Empty Server", "Common", ["cross 8s 4 34"]],
	[
		"effect-scout",
		"Bonk Shot",
		"Uncommon",
		["arc 3.6s 4 24", "burst 2.4s 4 38"],
	],
	[
		"effect-demoman",
		"Sticky Surprise",
		"Uncommon",
		["hover 2.4s 6 28", "burst 3s 3 46"],
	],
	[
		"effect-spy",
		"Cover Blown",
		"Uncommon",
		["tumble 6s 4 30", "whirl 2.4s 3 40"],
	],
	[
		"effect-sandvich",
		"Last Sandvich",
		"Uncommon",
		["cross 8s 3 36", "peek 4.5s 3 42"],
	],
	[
		"effect-teleporter",
		"Bread Teleport",
		"Uncommon",
		["whirl 3s 3 46", "tumble 4.5s 4 30"],
	],
	[
		"effect-engineer",
		"Sentry Stroll",
		"Rare",
		["march 11s 3 42", "tumble 5s 4 26", "twinkle 1.4s 3 20"],
	],
	["effect-upward", "Silo Launch", "Rare", ["rise 4s 3 40", "burst 2.6s 5 36"]],
	[
		"effect-pyro",
		"Balloon Friend",
		"Rare",
		["hover 3.2s 3 48", "tumble 6s 4 30", "march 9s 3 26"],
	],
	[
		"effect-manor",
		"House Guests",
		"Rare",
		["return 10s 3 42", "cross 6s 5 30"],
	],
	[
		"effect-smissmas",
		"Smissmas Delivery",
		"Rare",
		["tumble 6s 6 28", "whirl 4s 3 30", "peek 7s 2 46"],
	],
	[
		"effect-degroot",
		"Archery Lesson",
		"Epic",
		["dive 2.6s 6 38", "hover 2.8s 2 30", "peek 6s 2 44"],
	],
	[
		"effect-robots",
		"Robot Payday",
		"Epic",
		["march 12s 3 40", "tumble 5s 6 26", "burst 2.8s 3 42"],
	],
	[
		"effect-saucer",
		"Alien Abduction",
		"Epic",
		["cross 9s 2 56", "hover 2.2s 3 34", "twinkle 1.8s 9 14"],
	],
	[
		"effect-2fort",
		"Intel Walkout",
		"Legendary",
		["march 7s 1 58", "fall 7s 9 22", "twinkle 1.2s 3 32", "peek 8s 2 46"],
	],
	[
		"effect-crate",
		"Unboxing Day",
		"Legendary",
		["fall 6s 3 40", "tumble 4s 4 28", "burst 3s 4 44", "arc 5s 2 38"],
	],
]);
