// The drawn profile banners (#1837): id, name, quality, moving layers.
// Each picture is public/looks/<id>.svg in the web app; the words are in
// ./flair-words.
import { drawnFlair } from "./flair-item";

export const DRAWN_BANNERS = drawnFlair("banner", [
	["banner-2fort", "2Fort Bridge", "Common"],
	["banner-dustbowl", "Dustbowl Gate", "Common"],
	["banner-scout", "Scout Home Run", "Common"],
	["banner-crate", "Mann Co. Warehouse", "Common"],
	["banner-saxton", "Saxton Jungle", "Common"],
	["banner-medic", "Medic Waiting Room", "Common"],
	["banner-degroot", "Degroot Doorbell", "Uncommon"],
	["banner-upward", "Upward Cliff", "Uncommon"],
	["banner-sandvich", "Heavy's Fridge", "Uncommon"],
	["banner-hats", "Mount Hat", "Uncommon"],
	["banner-gravel-pit", "Gravel Pit C", "Uncommon"],
	["banner-demoman", "Demoman Loch", "Uncommon"],
	["banner-badwater", "Badwater Finish", "Rare", ["glow 1.5s"]],
	["banner-sawmill", "Sawmill Blade", "Rare", ["spin 6s 0s 50% 50%"]],
	["banner-hydro", "Hydro Leak", "Rare", ["fall 2.6s -1s"]],
	["banner-spy", "Spy Lineup", "Rare", ["rise 4s -1.6s"]],
	["banner-soldier", "Soldier Jump", "Rare", ["bob 2.6s"]],
	["banner-sniper", "Sniper Scope", "Rare", ["flash 3s"]],
	["banner-manor", "Mann Manor Photobomb", "Rare", ["peek 7s"]],
	[
		"banner-harvest",
		"Harvest Scarecrow",
		"Epic",
		["flicker 5s", "swing 3.5s 0s 50% 88%", "fly 17s -8.5s"],
	],
	[
		"banner-viaduct",
		"Viaduct Express",
		"Epic",
		["pass 14s -7s", "fall 6s", "fall 6s -3s"],
	],
	[
		"banner-pyro",
		"Pyroland Goggles",
		"Epic",
		["flicker 3s", "swing 3.5s 0s 37% 72%", "bob 3s"],
	],
	[
		"banner-conga",
		"Conga on Point",
		"Epic",
		["swing 4s 0s 50% 0%", "hop 1.8s", "hop 1.8s -0.9s"],
	],
	[
		"banner-engineer",
		"Engineer Campfire",
		"Legendary",
		["glow 3s", "flicker 2.4s", "swing 4s 0s 60% 62%", "rise 4s -1.6s"],
	],
	[
		"banner-robots",
		"Robot Wave",
		"Legendary",
		["glow 1.6s", "hop 2.2s", "hop 2.2s -1.1s", "fall 5s -2s"],
	],
]);
