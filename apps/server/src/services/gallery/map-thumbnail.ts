// Staff make a picture of a map's gallery the map's thumbnail (#426). The map
// database takes its covers from MapShot rows, so the picture gets one there,
// and the map's record (MapEntry.coverId) chooses it: the cards, the server
// list and the top of the map's page all follow
// (@hype/contracts/maps-cover). Taking it back hides that shot, and the usual
// cover order counts again. One thumbnail per map; the gallery row carries a
// flag, so its page can show which one it is without waiting for a cache.
import { DomainError } from "@hype/contracts/errors";
import type { GalleryStoredSetId } from "@hype/contracts/gallery";
import {
	GALLERY_SUBMISSION_ERROR_CODES as CODES,
	GALLERY_MAP_SET,
} from "@hype/contracts/gallery-submissions";
import type { GalleryThumbnailResult } from "@hype/contracts/gallery-submissions-schemas";
import { GalleryImageModel, MapEntryModel, MapShotModel } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";
import type { ClientSession, Types } from "mongoose";

import { logStaffAction, type StaffActor } from "../admin/logs";
import { MAP_DETAIL_CACHE } from "../maps/detail";
import { MAP_LIST_CACHE } from "../maps/list";
import { clearCache } from "../stats/cache";
import { galleryObjectKeys } from "./images-keys";
import { submissionStores } from "./submissions-storage";

const set: GalleryStoredSetId = GALLERY_MAP_SET;
/** The stored width a thumbnail is made from. */
const WIDTH = 1600;

interface Picture {
	color?: string | null;
	height: number;
	key: string;
	map?: string | null;
	takenAt: Date;
	thumbnail?: boolean | null;
	width: number;
}

const objectKeyOf = (key: string) =>
	galleryObjectKeys(set, key, "webp").widths[WIDTH];

const noPicture = () =>
	new DomainError(
		404,
		CODES.pictureNotFound,
		"No such picture in a map's gallery."
	);

/** Covers are cached in the list, the map's page and the server cards. */
function forgetCovers(): void {
	clearCache(MAP_DETAIL_CACHE);
	clearCache(MAP_LIST_CACHE);
}

/** The shown picture `key` and its map, or a 404. */
async function pictureOf(key: string, session: ClientSession) {
	const picture = await GalleryImageModel.findOne({ hidden: false, key, set })
		.session(session)
		.lean<Picture>();
	if (!picture?.map) {
		throw noPicture();
	}
	return { map: picture.map, picture };
}

/** Takes the thumbnail `key` back from `map`: its shot, cover and flag. */
async function withdraw(map: string, key: string, session: ClientSession) {
	const shot = await MapShotModel.findOneAndUpdate(
		{ objectKey: objectKeyOf(key) },
		{ $set: { status: "hidden" } },
		{ projection: { _id: 1 }, session }
	).lean<{ _id: Types.ObjectId }>();
	if (shot) {
		await MapEntryModel.updateOne(
			{ coverId: shot._id, name: map },
			{ $set: { coverId: null } },
			{ session }
		);
	}
	await GalleryImageModel.updateOne(
		{ key, set },
		{ $unset: { thumbnail: 1 } },
		{ session }
	);
}

/** Makes the shown picture `key` the thumbnail of its map. */
export async function setMapThumbnail(
	staff: StaffActor,
	key: string
): Promise<GalleryThumbnailResult> {
	const objectKey = objectKeyOf(key);
	const url = submissionStores()?.mediaUrl(objectKey);
	if (!url) {
		throw new DomainError(
			503,
			CODES.closed,
			"Pictures have no public address on this server, so none can be a thumbnail."
		);
	}
	const map = await withTransaction(async (session) => {
		const { map: name, picture } = await pictureOf(key, session);
		const before = await GalleryImageModel.find(
			{ key: { $ne: key }, map: name, set, thumbnail: true },
			{ key: 1 }
		)
			.session(session)
			.lean<{ key: string }[]>();
		for (const { key: old } of before) {
			// biome-ignore lint/performance/noAwaitInLoops: one transaction, one query at a time
			await withdraw(name, old, session);
		}
		const width = Math.min(WIDTH, picture.width);
		const shot = await MapShotModel.findOneAndUpdate(
			{ objectKey },
			{
				$set: {
					height: Math.round((picture.height * width) / picture.width),
					kind: "upload",
					mapName: name,
					status: "approved",
					takenAt: picture.takenAt,
					tint: picture.color ?? null,
					url,
					width,
				},
			},
			{ returnDocument: "after", session, upsert: true }
		).lean<{ _id: Types.ObjectId }>();
		if (!shot) {
			throw noPicture();
		}
		await MapEntryModel.updateOne(
			{ name },
			{ $set: { coverId: shot._id, updatedBy: { name: staff.name } } },
			{ session, upsert: true }
		);
		await GalleryImageModel.updateOne(
			{ key, set },
			{ $set: { thumbnail: true } },
			{ session }
		);
		// A second click is no second choice.
		if (!picture.thumbnail) {
			await logStaffAction(
				staff,
				`made the player screenshot ${key} the thumbnail of ${name}`,
				{ session }
			);
		}
		return name;
	});
	forgetCovers();
	return { id: key, map, thumbnail: true };
}

/** Puts back the usual cover of the map whose thumbnail is `key`. */
export async function clearMapThumbnail(
	staff: StaffActor,
	key: string
): Promise<GalleryThumbnailResult> {
	const map = await withTransaction(async (session) => {
		const { map: name, picture } = await pictureOf(key, session);
		// Done already (a second click): nothing to change.
		if (picture.thumbnail) {
			await withdraw(name, key, session);
			await logStaffAction(
				staff,
				`took the player screenshot ${key} off as the thumbnail of ${name}`,
				{ session }
			);
		}
		return name;
	});
	forgetCovers();
	return { id: key, map, thumbnail: false };
}

/** A picture taken out of its map's gallery is not its thumbnail either. */
export async function dropMapThumbnail(key: string): Promise<void> {
	const picture = await GalleryImageModel.findOne(
		{ key, set, thumbnail: true },
		{ map: 1 }
	).lean<{ map?: string | null }>();
	const map = picture?.map;
	if (map) {
		await withTransaction((session) => withdraw(map, key, session));
		forgetCovers();
	}
}
