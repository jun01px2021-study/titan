// The looped music kinds of the Staff Item Editor, apart from
// ./staff-item-kinds so that file stays short. The function of each is
// "<sound>,<loop seconds>" (titan-effects/cache.sp). The say sounds are here
// for the same reason; theirs is a slug of ./say-sounds.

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
];
