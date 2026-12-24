// The looped music kinds of the Staff Item Editor, apart from
// ./staff-item-kinds so that file stays short. The function of each is
// "<sound>,<loop seconds>" (titan-effects/cache.sp). The say sounds, the
// entrance themes and the spray sounds are here for the same reason; theirs is
// a slug of ./say-sounds or ./entrance-spray-sounds.

import {
	ENTRANCE_THEME_FUNCTION_FORMAT,
	ENTRANCE_THEME_ITEM_TYPE,
	SPRAY_SOUND_FUNCTION_FORMAT,
	SPRAY_SOUND_ITEM_TYPE,
} from "./entrance-spray-sounds";
import { SAY_SOUND_FOLDER, SAY_SOUND_ITEM_TYPE } from "./say-sounds";
import type { ItemKindDef } from "./staff-item-kinds";

export const MUSIC_ITEM_KINDS: readonly ItemKindDef[] = [
	{
		group: "sound",
		hint: "Music looped by the player's dispenser. The length is how long one loop lasts.",
		id: "dispenserTheme",
		input: "soundSeconds",
		label: "Dispenser music",
		soundDir: 22,
		types: ["Dispenser Theme"],
	},
	{
		group: "sound",
		hint: "Music looped for the player while they are in their team's spawn room. The length is how long one loop lasts.",
		id: "spawnMusic",
		input: "soundSeconds",
		label: "Spawn music",
		soundDir: 78,
		types: ["Spawn Music"],
	},
	{
		group: "sound",
		hint: "Music looped for the player while they are in an MvM upgrade station. The length is how long one loop lasts.",
		id: "upgradeMusic",
		input: "soundSeconds",
		label: "Upgrade station music",
		soundDir: 81,
		types: ["Upgrade Station Music"],
	},
	{
		group: "sound",
		hint: "A sound the owner plays for everyone by typing its word in the game chat. Only the sounds in the titan-saysounds plugin play in game.",
		id: "saySound",
		input: "sound",
		label: "Say sound",
		soundDir: SAY_SOUND_FOLDER,
		types: [SAY_SOUND_ITEM_TYPE],
	},
	// These two play Valve's own files, which are not hosted: no soundDir, so
	// the site shows no play button (#303, #306).
	{
		functionFormat: ENTRANCE_THEME_FUNCTION_FORMAT,
		group: "sound",
		hint: "A sound for everyone on the server when the owner joins. Only the sounds in the titan-effects plugin play in game.",
		id: "entranceTheme",
		input: "sound",
		label: "Entrance theme",
		types: [ENTRANCE_THEME_ITEM_TYPE],
	},
	{
		functionFormat: SPRAY_SOUND_FUNCTION_FORMAT,
		group: "sound",
		hint: "The sound of the owner's sprays. Only the sounds in the titan-effects plugin play in game.",
		id: "spraySound",
		input: "sound",
		label: "Spray sound",
		types: [SPRAY_SOUND_ITEM_TYPE],
	},
];
