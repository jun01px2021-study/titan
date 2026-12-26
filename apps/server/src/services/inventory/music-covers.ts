// Cover art of the music items (#1736): the song's own cover on a record
// sleeve, next to the item art under /assets/images/items/music (and its WebP
// copies under items-256 and items-512). ./music-cover-list.ts says which song
// has which cover and where it is from; scripts/music-covers draws the pictures.
//
// Taking one down: staff set the item's picture back to the shared record (or
// to another picture) in the item editor. Every song gets its cover once (the
// marker in `data_migrations` names the songs done), so that choice stays.
import {
	ROUND_MUSIC_ITEM_TYPE,
	ROUND_START_MUSIC_ITEM_TYPE,
} from "@hype/contracts/round-music";
import { mongoose, StoreItemModel } from "@hype/db";

import { invalidateStoreCatalog } from "./catalog-cache";
import { MUSIC_COVERS, type MusicCover } from "./music-cover-list";

export const MUSIC_COVERS_MIGRATION_ID = "music-covers-1736";

/** What stands before the song in the name of each kind of music item. */
export const MUSIC_PREFIXES: readonly string[] = [
	"Dispenser Music",
	"REM",
	ROUND_MUSIC_ITEM_TYPE,
	ROUND_START_MUSIC_ITEM_TYPE,
	"Spawn Music",
	"Upgrade Station Music",
];

/** The shared pictures the site draws as a record with initials. */
export const SHARED_RECORDS = [
	"images/items/dispenser_music.png",
	"images/items/dispenser_music_2.png",
	"images/items/rem.png",
];

interface Marker {
	_id: string;
	at: Date;
	/** The songs whose items got their cover. */
	songs: string[];
}

const markers = () => mongoose.connection.collection<Marker>("data_migrations");

/** The picture of `cover` in the item art. */
export const musicCoverImage = (cover: string): string =>
	`images/items/music/${cover}.png`;

/**
 * Gives the items of every song with a sure match its cover, once per song. An
 * item with a picture of its own keeps it. A song without items waits until it
 * has one. Returns how many items changed.
 */
export async function setMusicCovers(
	covers: readonly MusicCover[] = MUSIC_COVERS
): Promise<number> {
	const marker = await markers().findOne({ _id: MUSIC_COVERS_MIGRATION_ID });
	const done = new Set(marker?.songs);
	const due = covers.flatMap(({ cover, song }) =>
		cover && !done.has(song) ? [{ cover, song }] : []
	);
	if (due.length === 0) {
		return 0;
	}
	const named = (song: string) => ({
		name: { $in: MUSIC_PREFIXES.map((prefix) => `${prefix}: ${song}`) },
	});
	const known = new Set(
		await StoreItemModel.distinct("name", {
			name: { $in: due.flatMap(({ song }) => named(song).name.$in) },
		})
	);
	const ready = due.filter(({ song }) =>
		named(song).name.$in.some((name) => known.has(name))
	);
	if (ready.length === 0) {
		return 0;
	}
	const { modifiedCount } = await StoreItemModel.bulkWrite(
		ready.map(({ cover, song }) => ({
			updateMany: {
				filter: { ...named(song), image: { $in: SHARED_RECORDS } },
				update: { $set: { image: musicCoverImage(cover) } },
			},
		}))
	);
	await markers().updateOne(
		{ _id: MUSIC_COVERS_MIGRATION_ID },
		{
			$addToSet: { songs: { $each: ready.map(({ song }) => song) } },
			$set: { at: new Date() },
		},
		{ upsert: true }
	);
	if (modifiedCount > 0) {
		invalidateStoreCatalog();
	}
	return modifiedCount;
}
