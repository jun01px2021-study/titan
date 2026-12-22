// Music items (#305): the site's Christmas carol, rendered to a loop and sold
// as Spawn Music (titan-effects spawnmusic.sp) and as a Dispenser Music
// (dispenser.sp). The files and how they were made are in
// game/custom/christmas-music/CREDITS.md; they live on FastDL (release
// content-20261222-christmas-music), never in git. Like the meme sounds, an
// item goes on sale only once its file answers on FastDL.
//
// The Upgrade Station Music (#1448, titan-effects upgrademusic.sp) is TF2's own
// unused track: the game plays the copy every player already has, and the file
// on FastDL (stock-sound-previews.yml) is only for the site's play button.
import {
	ensureSoundItems,
	type Fetcher,
	type SoundItemDef,
} from "./meme-sounds";

/** Legacy ids 4050 on, clear of the meme sounds (4040-4045). */
export const MUSIC_ITEM_FIRST_ID = 4050;

/** "<sound>,<loop seconds>", as dispenser and spawn music read it. */
export const JINGLE_BELLS_FUNCTION = "xmas_jingle_bells,77.14";

/** The stock TF2 track (UPGRADEMUSIC_STOCK in upgrademusic.sp), 60.432 s. */
export const UPGRADE_MACHINE_FUNCTION = "tf_music_upgrade_machine,60.43";

export const MUSIC_ITEMS: SoundItemDef[] = [
	{
		description:
			"Loops Jingle Bells, played by the titan.tf Christmas band, for you while you are in your team's spawn room. It stops when you leave.",
		function: JINGLE_BELLS_FUNCTION,
		image: "images/items/rem.png",
		legacyId: MUSIC_ITEM_FIRST_ID,
		name: "Spawn Music: Jingle Bells (Titan Christmas)",
		price: 14_999,
		quality: "Rare",
		type: "Spawn Music",
	},
	{
		description:
			"Your Dispensers loop Jingle Bells, played by the titan.tf Christmas band, until they are destroyed or carried.",
		function: JINGLE_BELLS_FUNCTION,
		image: "images/items/dispenser_music_2.png",
		legacyId: MUSIC_ITEM_FIRST_ID + 1,
		name: "Dispenser Music: Jingle Bells (Titan Christmas)",
		price: 9999,
		quality: "Uncommon",
		type: "Dispenser Theme",
	},
	{
		description:
			"Loops the Upgrade Station tune TF2 shipped but never played, for you while you are in an MvM upgrade station. It stops when you leave or the wave starts.",
		function: UPGRADE_MACHINE_FUNCTION,
		image: "images/items/rem.png",
		legacyId: MUSIC_ITEM_FIRST_ID + 2,
		name: "Upgrade Station Music: The Lost Tune",
		price: 9999,
		quality: "Uncommon",
		type: "Upgrade Station Music",
	},
];

/** Adds the music items whose files are on FastDL (ensureSoundItems). */
export const ensureMusicItems = (
	items: readonly SoundItemDef[] = MUSIC_ITEMS,
	fetcher: Fetcher = fetch
): Promise<number> => ensureSoundItems(items, fetcher);
