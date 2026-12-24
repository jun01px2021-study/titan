// The drawn avatar frames (#1837): id, name, quality, moving layers.
// Each picture is public/looks/<id>.svg in the web app; the words are in
// ./flair-words.
import { drawnFlair } from "./flair-item";

export const DRAWN_FRAMES = drawnFlair("frame", [
	["frame-sniper-jar", "Sniper's Jar", "Common"],
	["frame-2fort", "2Fort Intel", "Common"],
	["frame-viaduct", "Viaduct Icicles", "Common"],
	["frame-scout", "Scout Bats", "Common"],
	["frame-pan", "Frying Pan", "Common"],
	["frame-spy", "Spy Backstab", "Common"],
	["frame-harvest", "Harvest Pumpkin", "Uncommon"],
	["frame-dustbowl", "Dustbowl Mine", "Uncommon"],
	["frame-degroot", "Degroot Keep", "Uncommon"],
	["frame-sandvich", "Heavy Sandvich", "Uncommon"],
	["frame-pyroland", "Pyroland Donut", "Uncommon"],
	["frame-saxton", "Saxton Jungle", "Uncommon"],
	["frame-badwater", "Badwater Cart", "Rare", ["spin 16s"]],
	["frame-soldier", "Soldier Dog Tags", "Rare", ["swing 1.8s 0s 75% 70%"]],
	["frame-manor", "Manor Ghost", "Rare", ["back 11s"]],
	["frame-medic", "Medic Doves", "Rare", ["hop 3.5s"]],
	["frame-hydro", "Hydro Power", "Rare", ["flicker 3s"]],
	["frame-afk", "AFK in Spawn", "Rare", ["bob 2.5s"]],
	[
		"frame-gravel-pit",
		"Gravel Pit Points",
		"Epic",
		["glow 1.6s", "glow 1.6s -0.8s", "glow 1.1s -0.4s"],
	],
	[
		"frame-hats",
		"Too Many Hats",
		"Epic",
		["swing 1.7s 0s 25% 25%", "swing 2.1s -1s 75% 75%", "hop 3s"],
	],
	[
		"frame-overtime",
		"Overtime Clock",
		"Epic",
		["shake 2s", "tick 12s", "blink 1.2s"],
	],
	[
		"frame-demoman",
		"Demoman Stickies",
		"Epic",
		["blink 1.4s", "pop 5s", "pop 5s -2.2s"],
	],
	[
		"frame-minigun",
		"Heavy Minigun",
		"Legendary",
		["flash 1.6s", "spin 5s", "fall 2.2s", "fall 2.2s -1.1s"],
	],
	[
		"frame-engineer",
		"Engineer Nest",
		"Legendary",
		["recoil 1.6s", "flash 1.6s", "swing 1.4s 0s 74% 26%", "rise 3s"],
	],
]);
