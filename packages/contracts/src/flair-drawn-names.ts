// The drawn name styles (#1837): id, name, quality, moving layers.
// Each picture is public/looks/<id>.svg in the web app; the words are in
// ./flair-words.
import { drawnFlair } from "./flair-item";

export const DRAWN_NAMES = drawnFlair("nameStyle", [
	["name-soldier", "Soldier Camouflage", "Common"],
	["name-demoman", "Demoman Tartan", "Common"],
	["name-sniper-jar", "Jar Half Full", "Common"],
	["name-saxton", "Saxton Tiger", "Common"],
	["name-missing-texture", "Missing Texture", "Common"],
	["name-engineer", "Engineer Blueprint", "Uncommon"],
	["name-2fort", "2Fort Cow", "Uncommon"],
	["name-viaduct", "Viaduct Snow Bridge", "Uncommon"],
	["name-degroot", "Degroot Longsword", "Uncommon"],
	["name-badwater", "Badwater Payload", "Rare", ["pass 14s -5.8s"]],
	["name-pyroland", "Pyroland Birthday", "Rare", ["flicker 3s"]],
	["name-scout", "Scout Home Run", "Rare", ["fly 7s -4.2s"]],
	["name-medic", "Medic Pulse", "Rare", ["drift 6s"]],
	[
		"name-upward",
		"Upward Liftoff",
		"Epic",
		["flicker 2.5s", "flicker 3.2s -1.4s", "glow 3.5s"],
	],
	["name-manor", "Mann Manor Lights", "Epic", ["fly 11s -6.6s", "blink 5s"]],
	["name-spy", "Spy Sapper", "Epic", ["drift 9s", "blink 1.6s", "flash 3s"]],
	[
		"name-robots",
		"Robot Tank Wave",
		"Legendary",
		["drift 24s", "pass 15s -6.3s", "blink 2s"],
	],
	[
		"name-australium",
		"Australium Meltdown",
		"Legendary",
		["drift 20s", "fall 3.2s -1.5s", "glow 1.8s", "glow 1.8s -1.8s"],
	],
]);
