// Meme sounds (#1267): Medic Calls and Battle Cries made from freely licensed
// (CC0) recordings, credited in game/custom/meme-sounds/CREDITS.md. The files
// live on FastDL (release content-20261221-meme-sounds), never in git; the
// game adds them to the downloads table (titan-effects voice.sp) and the site
// plays them through /item-sounds like every other sound item. The ensure job
// adds an item to the catalog only once its file answers on FastDL, so nothing
// goes on sale that cannot be heard.
import { StoreItemModel } from "@hype/db";

import { ensureReleasedItems, type ReleasedItemDef } from "./released-items";

/** A released sound item: the stored type keeps the legacy name (#846). */
export interface SoundItemDef extends Omit<ReleasedItemDef, "type"> {
	type: "Battle Call" | "Medic Cry";
}

/** Legacy ids 4040-4045, clear of the cards and the consumables. */
export const MEME_SOUND_FIRST_ID = 4040;

const MEDIC_DESCRIPTION = "Replaces your MEDIC! voice line with";
const BATTLE_DESCRIPTION = "Replaces your Battle Cry voice lines with";

const medicCall = (
	offset: number,
	name: string,
	fn: string,
	what: string
): SoundItemDef => ({
	description: `${MEDIC_DESCRIPTION} ${what}`,
	function: fn,
	image: "images/items/medic_call.png",
	legacyId: MEME_SOUND_FIRST_ID + offset,
	name: `Medic Call: ${name}`,
	price: 2999,
	quality: "Uncommon",
	type: "Medic Cry",
});

const battleCry = (
	offset: number,
	name: string,
	fn: string,
	what: string
): SoundItemDef => ({
	description: `${BATTLE_DESCRIPTION} ${what}`,
	function: fn,
	image: "images/items/battle_cry.png",
	legacyId: MEME_SOUND_FIRST_ID + offset,
	name: `Battle Cry: ${name}`,
	price: 2499,
	quality: "Uncommon",
	type: "Battle Call",
});

export const MEME_SOUND_ITEMS: SoundItemDef[] = [
	medicCall(0, "Huh?", "meme_huh", 'a confused "Huh?".'),
	medicCall(1, "Oof", "meme_oof", 'a short "Oof".'),
	medicCall(2, "Bruh", "meme_bruh", 'a tired "Bruh".'),
	battleCry(3, "Air Horn", "meme_airhorn", "a DJ air horn."),
	battleCry(4, "Yeet!", "meme_yeet", 'a loud "Yeet!".'),
	battleCry(5, "Bonk", "meme_bonk", "a cartoon bonk."),
];

const FASTDL_BASE = "https://zeus.titan.tf/tf";
/** FastDL lets through requests from the site's pages (app/item-sounds/serve.ts). */
const SITE_REFERER = "https://titan.tf/";
const CHECK_TIMEOUT_MS = 10_000;

/** The sound folder of each stored type (staff-item-kinds.ts soundDir). */
const SOUND_DIR: Record<SoundItemDef["type"], number> = {
	"Battle Call": 6,
	"Medic Cry": 7,
};

/** The bzip2-packed file of a sound item on FastDL. */
export const fastDlUrl = (item: SoundItemDef): string =>
	`${FASTDL_BASE}/sound/Titan2.1/Content/Items/${SOUND_DIR[item.type]}/${item.function}.mp3.bz2`;

type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

/** The items whose sound file is on FastDL; a failed check counts as missing. */
export async function onFastDl(
	items: readonly SoundItemDef[],
	fetcher: Fetcher = fetch
): Promise<SoundItemDef[]> {
	const found = await Promise.all(
		items.map(async (item) => {
			try {
				const res = await fetcher(fastDlUrl(item), {
					headers: { Referer: SITE_REFERER },
					method: "HEAD",
					signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
				});
				return res.ok;
			} catch {
				return false;
			}
		})
	);
	return items.filter((_, i) => found[i]);
}

/**
 * Adds the meme sound items the catalog is missing, once their files are on
 * FastDL. Reads the catalog first, so FastDL is asked only about missing
 * items (nothing at all once all are in). Returns how many were added.
 */
export async function ensureMemeSoundItems(
	items: readonly SoundItemDef[] = MEME_SOUND_ITEMS,
	fetcher: Fetcher = fetch
): Promise<number> {
	const have = new Set(
		(
			await StoreItemModel.find(
				{ legacyId: { $in: items.map((i) => i.legacyId) } },
				{ legacyId: 1 }
			).lean()
		).map((d) => d.legacyId)
	);
	const missing = items.filter((i) => !have.has(i.legacyId));
	if (missing.length === 0) {
		return 0;
	}
	return ensureReleasedItems(await onFastDl(missing, fetcher));
}
