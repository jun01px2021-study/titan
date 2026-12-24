/**
 * The sound settings: what the servers may play for the player, and how loud.
 * Rows of `./player-settings`.
 */
import { flag, percent } from "./player-setting-types";

export const SOUND_SETTINGS = [
	flag("mute", "Custom Item Sounds", false, {
		description:
			"Battle Cries, Dispenser Music, REMs. They download in game when you allow custom downloads, or with Titan Launcher.",
		inverted: true,
	}),
	percent("volume", "Volume", 0),
	{
		...percent("radioVolume", "Radio Volume", 10),
		description: "How loud !radio plays.",
	},
	flag("music", "Server Music", true, {
		description: "All music Titan plays, and !radio. In game: !music.",
	}),
	flag("levelUpSounds", "Level Up Sounds", true, {
		description: "Your level-up sound and other players' voice lines.",
	}),
	flag("lootSounds", "Loot Sounds", true, {
		description: "Supply drops, supply chests, fragments and item drops.",
	}),
	flag("saySounds", "Say Sounds", true, {
		description: "Hear the sounds players start from chat.",
	}),
	flag("saySoundsChat", "Say Sound Messages", true),
	flag("entranceThemes", "Entrance Themes", true, {
		description: "Hear the themes of players who join.",
	}),
	flag("roundStartMusic", "Round Start Music", true, {
		description: "Hear the music of a random player when a round starts.",
	}),
	flag("seasonalMusic", "Seasonal Spawn Music", true, {
		description:
			"TF2's own holiday music in your spawn room. Only during seasonal events.",
		seasonal: true,
	}),
];
