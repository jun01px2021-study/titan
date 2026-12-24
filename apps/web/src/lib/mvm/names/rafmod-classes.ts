// The map objects Rafmod adds to TF2 (#919), read from the code of the build
// our servers run (20250703). TF2's own come from its files, in ./lists.

import type { NameEntry } from "./entry";

export const RAFMOD_CLASSES: readonly NameEntry[] = [
	{
		group: "logic",
		label: "Spawn detector",
		means: "Says when an object of a type appears",
		name: "$entity_spawn_detector",
		rafmod: true,
	},
	{
		group: "logic",
		label: "Filter: box",
		means: "Lets through what is in a box around an object",
		name: "$filter_bbox",
		rafmod: true,
	},
	{
		group: "logic",
		label: "Filter: saved property",
		means: "Lets through objects by a property of the game code",
		name: "$filter_datamap",
		rafmod: true,
	},
	{
		group: "logic",
		label: "Filter: weapon",
		means: "Lets through damage from an item",
		name: "$filter_itemname",
		rafmod: true,
	},
	{
		group: "logic",
		label: "Filter: object setting",
		means: "Lets through objects whose setting has a value",
		name: "$filter_keyvalue",
		rafmod: true,
	},
	{
		group: "logic",
		label: "Filter: distance",
		means: "Lets through what is close to an object",
		name: "$filter_proximity",
		rafmod: true,
	},
	{
		group: "logic",
		label: "Filter: network property",
		means: "Lets through objects by a property sent to players",
		name: "$filter_sendprop",
		rafmod: true,
	},
	{
		group: "logic",
		label: "Filter: special damage",
		means: "Lets through one special kind of damage",
		name: "$filter_specialdamagetype",
		rafmod: true,
	},
	{
		group: "logic",
		label: "Filter: Rafmod variable",
		means: "Lets through objects whose $ setting has a value",
		name: "$filter_variable",
		rafmod: true,
	},
	{
		group: "senses",
		label: "Sight blocker",
		means: "Robots do not see through it",
		name: "$func_block_los",
		rafmod: true,
	},
	{
		group: "logic",
		label: "Vector value",
		means: "Keeps three numbers for other objects",
		name: "$math_vector",
		rafmod: true,
	},
	{
		group: "script",
		label: "Lua script",
		means: "Runs a Lua script of the mission",
		name: "$script_manager",
		rafmod: true,
	},
	{
		group: "spawn",
		label: "Robot spawner",
		means: "Makes robots without a wave",
		name: "$tf_bot_spawn",
		rafmod: true,
	},
	{
		group: "senses",
		label: "Target detector",
		means: "A zone that finds the nearest target in its view",
		name: "$trigger_detector",
		rafmod: true,
	},
	{
		group: "weapons",
		label: "Weapon spawner",
		means: "Drops a weapon players can pick up",
		name: "$weapon_spawner",
		rafmod: true,
	},
];
