// The sounds a player makes themselves, in the Staff Item Editor, apart from
// ./staff-item-kinds so that file stays short. The function of each is the
// name of its file (titan-effects/voice.sp). The looped music is in
// ./staff-item-kind-music.

import type { ItemKindDef } from "./staff-item-kinds";

export const SOUND_ITEM_KINDS: readonly ItemKindDef[] = [
	{
		group: "sound",
		hint: "Played when the player calls a battle cry.",
		id: "battleCall",
		input: "sound",
		label: "Battle cry",
		soundDir: 6,
		types: ["Battle Call"],
	},
	{
		group: "sound",
		hint: "Played when the player dies.",
		id: "deathCry",
		input: "sound",
		label: "Death cry",
		soundDir: 15,
		types: ["Death Cry"],
	},
	{
		group: "sound",
		hint: "Played when the player calls for a Medic.",
		id: "medicCry",
		input: "sound",
		label: "Medic call",
		soundDir: 7,
		types: ["Medic Cry"],
	},
	{
		group: "sound",
		hint: "Played when the player taunts.",
		id: "tauntReaction",
		input: "sound",
		label: "Taunt music",
		soundDir: 8,
		types: ["Taunt Reaction"],
	},
	{
		group: "sound",
		hint: "Played when the player's Medic uses an ubercharge.",
		id: "uberchargeReaction",
		input: "sound",
		label: "Ubercharge music",
		soundDir: 9,
		types: ["Ubercharge Reaction"],
	},
	{
		group: "sound",
		hint: "Played when the player charges with a shield as a Demoman.",
		id: "chargeReaction",
		input: "sound",
		label: "Charge music",
		soundDir: 23,
		types: ["Charge Reaction"],
	},
	{
		group: "sound",
		hint: "Music played at the end of a round.",
		id: "rem",
		input: "sound",
		label: "Round-end music",
		soundDir: 24,
		types: ["REM"],
	},
];
