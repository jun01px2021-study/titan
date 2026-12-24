// One-off data steps of the release that adds the name tag slot after the
// name (scripts/name-tags-release.ts). Both are safe to run again. Step 1 also
// runs at a deploy, once (#231, the job `starred-name-tags`).
//
// 1. A tag whose name has a "*" printed after the name while there was one
//    slot. Once slot 60 exists the slot decides the side, so such a tag worn
//    in slot 3 moves to slot 60 (when that slot of the preset is free): no
//    player's name changes on release day. It runs once (a marker): a starred
//    tag a player puts before the name afterwards is their choice and stays.
// 2. Workshop submissions stored a Name Dye's colours "blu,red" (legacy PHP);
//    every plugin and store item reads "red,blu". The stored submissions are
//    swapped once; a marker in `data_migrations` makes a re-run a no-op.
import { NAME_TAG_SLOT } from "@hype/contracts/name-tags";
import {
	LoadoutSlotModel,
	mongoose,
	StoreItemModel,
	WorkshopSubmissionModel,
} from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { withTransaction } from "@hype/db/lib/tx";

import { moveRememberedSlot } from "./loadout";

const DUPLICATE_KEY = 11_000;

export interface StarredMoveResult {
	/** Slot 3 rows holding a starred tag. */
	found: number;
	/** Moved to slot 60. */
	moved: number;
	/** Left in slot 3: slot 60 of that preset already holds something. */
	skipped: number;
}

/** Step 1: starred tags worn in slot 3 move to slot 60 where it is free. */
export async function moveStarredTagsToBackSlot({
	dryRun = false,
	signal,
}: {
	dryRun?: boolean;
	signal?: AbortSignal;
} = {}): Promise<StarredMoveResult> {
	const starred = await StoreItemModel.find(
		{ name: { $regex: "\\*" }, type: { $regex: "Name Tag" } },
		{ _id: 1 }
	).lean();
	const ids = starred.map((s) => s._id);
	const rows = await LoadoutSlotModel.find(
		{ itemId: { $in: ids }, slot: NAME_TAG_SLOT.front },
		{ itemId: 1, preset: 1, userId: 1 }
	).lean();
	const result: StarredMoveResult = {
		found: rows.length,
		moved: 0,
		skipped: 0,
	};
	for (const row of rows) {
		if (signal?.aborted) {
			break;
		}
		// biome-ignore lint/performance/noAwaitInLoops: one-off release step, one short transaction per row
		const moved = await withTransaction(async (session) => {
			const taken = await LoadoutSlotModel.exists({
				preset: row.preset,
				slot: NAME_TAG_SLOT.back,
				userId: row.userId,
			}).session(session);
			if (taken) {
				return false;
			}
			if (dryRun) {
				return true;
			}
			const res = await LoadoutSlotModel.updateOne(
				{ _id: row._id, itemId: row.itemId, slot: NAME_TAG_SLOT.front },
				{ $set: { slot: NAME_TAG_SLOT.back } },
				{ session }
			);
			if (res.modifiedCount === 0) {
				return false;
			}
			// The copy remembers its slot (default slot of the next equip).
			await moveRememberedSlot(
				row.userId,
				// Never null: the rows were found by their itemId.
				row.itemId as mongoose.Types.ObjectId,
				{ from: NAME_TAG_SLOT.front, to: NAME_TAG_SLOT.back },
				session
			);
			return true;
		}).catch((error: unknown) => {
			// A concurrent equip filled slot 60 first: leave the tag where it is.
			if ((error as { code?: number }).code === DUPLICATE_KEY) {
				return false;
			}
			throw error;
		});
		if (moved) {
			result.moved += 1;
		} else {
			result.skipped += 1;
		}
	}
	return result;
}

/** `data_migrations` marker of step 1. */
export const STARRED_TAGS_MIGRATION_ID = "starred-name-tags-231";

export const WORKSHOP_DYE_MIGRATION_ID = "workshop-name-dye-red-first";

interface MigrationMarker {
	_id: string;
	at: Date;
	changed: number;
}

const markers = () =>
	mongoose.connection.collection<MigrationMarker>("data_migrations");

/**
 * Step 1, once: null when it already ran. The marker of step 2 counts too: the
 * release script writes it after step 1, so a database it ran on had its tags
 * moved before step 1 had a marker of its own. A run cut short (`signal`)
 * writes no marker; the next one goes on with what is still in slot 3.
 */
export async function moveStarredTagsOnce({
	dryRun = false,
	signal,
}: {
	dryRun?: boolean;
	signal?: AbortSignal;
} = {}): Promise<StarredMoveResult | null> {
	const done = await markers().findOne({
		_id: { $in: [STARRED_TAGS_MIGRATION_ID, WORKSHOP_DYE_MIGRATION_ID] },
	});
	if (done) {
		return null;
	}
	const result = await moveStarredTagsToBackSlot({ dryRun, signal });
	if (dryRun || signal?.aborted) {
		return result;
	}
	await markers()
		.insertOne({
			_id: STARRED_TAGS_MIGRATION_ID,
			at: new Date(),
			changed: result.moved,
		})
		.catch((error: unknown) => {
			// Another run finished first: same result.
			if (!isDuplicateKeyError(error)) {
				throw error;
			}
		});
	return result;
}

/** "blu,red" → "red,blu"; anything else unchanged. */
export function swapDyeOrder(fn: string): string {
	const parts = fn.split(",");
	if (parts.length !== 2) {
		return fn;
	}
	return `${parts[1]},${parts[0]}`;
}

/**
 * Step 2: stored workshop Name Dye functions become "red,blu". Runs once:
 * returns null when the marker says it already ran.
 */
export async function fixWorkshopNameDyeOrder({
	dryRun = false,
}: {
	dryRun?: boolean;
} = {}): Promise<{ changed: number } | null> {
	return await withTransaction(async (session) => {
		const done = await markers().findOne(
			{ _id: WORKSHOP_DYE_MIGRATION_ID },
			{ session }
		);
		if (done) {
			return null;
		}
		const docs = await WorkshopSubmissionModel.find(
			{ itemFunction: { $regex: "," }, itemType: "Name Dye" },
			{ itemFunction: 1 },
			{ session }
		).lean();
		const writes = docs
			.map((d) => ({ from: d.itemFunction, id: d._id }))
			.filter((d) => swapDyeOrder(d.from) !== d.from);
		if (dryRun) {
			return { changed: writes.length };
		}
		if (writes.length > 0) {
			await WorkshopSubmissionModel.bulkWrite(
				writes.map((w) => ({
					updateOne: {
						filter: { _id: w.id, itemFunction: w.from },
						// Keep `updatedAt`: this is not an edit by the author.
						timestamps: false,
						update: { $set: { itemFunction: swapDyeOrder(w.from) } },
					},
				})),
				{ session }
			);
		}
		await markers().insertOne(
			{
				_id: WORKSHOP_DYE_MIGRATION_ID,
				at: new Date(),
				changed: writes.length,
			},
			{ session }
		);
		return { changed: writes.length };
	});
}
