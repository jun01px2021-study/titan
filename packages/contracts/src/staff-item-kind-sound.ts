// The sounds a player makes themselves, in the Staff Item Editor, apart from
// ./staff-item-kinds so that file stays short. The function of each is the
// name of its file (titan-effects/voice.sp). The looped music is in
// ./staff-item-kind-music.

import {
	MENTION_SOUND_FOLDER,
	MENTION_SOUND_FUNCTION_FORMAT,
	MENTION_SOUND_ITEM_TYPE,
} from "./mention-sounds";
import type { ItemKindDef } from "./staff-item-kinds";

export const SOUND_ITEM_KINDS: readonly ItemKindDef[] = [
	{
		group: "sound",
		id: "battleCall",
		input: "sound",
		label: "Battle cry",
		soundDir: 6,
		types: ["Battle Call"],
	},
	{
		group: "sound",
		id: "deathCry",
		input: "sound",
		label: "Death cry",
		soundDir: 15,
		types: ["Death Cry"],
	},
	{
		group: "sound",
		id: "medicCry",
		input: "sound",
		label: "Medic call",
		soundDir: 7,
		types: ["Medic Cry"],
	},
	{
		functionFormat: MENTION_SOUND_FUNCTION_FORMAT,
		group: "sound",
		id: "mentionSound",
		input: "sound",
		label: "Mention sound",
		soundDir: MENTION_SOUND_FOLDER,
		types: [MENTION_SOUND_ITEM_TYPE],
	},
	{
		group: "sound",
		id: "tauntReaction",
		input: "sound",
		label: "Taunt music",
		soundDir: 8,
		types: ["Taunt Reaction"],
	},
	{
		group: "sound",
		id: "uberchargeReaction",
		input: "sound",
		label: "Ubercharge music",
		soundDir: 9,
		types: ["Ubercharge Reaction"],
	},
	{
		group: "sound",
		id: "chargeReaction",
		input: "sound",
		label: "Charge music",
		soundDir: 23,
		types: ["Charge Reaction"],
	},
	{
		group: "sound",
		id: "rem",
		input: "sound",
		label: "Round-end music",
		soundDir: 24,
		types: ["REM"],
	},
];
