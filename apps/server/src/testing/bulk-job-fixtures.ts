// Fixtures of the bulk job suites (#1721): store items and chests, and small
// steps of a worker. Import it only after the test file has set
// `DATABASE_URL` (the game domains read it on import).
import {
	BulkJobDropModel,
	BulkJobModel,
	InventoryItemModel,
	StoreItemModel,
} from "@hype/db";

import { claimJob } from "../services/bulk-jobs/claims";
import { workJob } from "../services/bulk-jobs/engine";
import type { BulkJobRow, ObjectId } from "../services/bulk-jobs/types";
import { invalidateStoreCatalog } from "../services/inventory/catalog-cache";

let seq = 0;

export async function makeItem(fields: Record<string, unknown> = {}) {
	seq += 1;
	const [doc] = await StoreItemModel.create([
		{
			name: `Item ${seq}`,
			quality: "Common",
			type: "Miscellaneous",
			...fields,
		},
	]);
	if (!doc) {
		throw new Error("create failed");
	}
	// The in-process catalogue is up to a minute old: it must know this item.
	invalidateStoreCatalog();
	return doc;
}

/** Price 0 keeps a chest out of what chests drop. */
export const makeEmptyChest = (quality: string) =>
	makeItem({ function: "Chest", price: 0, quality });

/** A Rare chest with something to drop, also for the 3% upgrade to Epic. */
export async function makeChest() {
	await makeItem({ price: 500, quality: "Rare" });
	await makeItem({ price: 500, quality: "Epic" });
	return await makeEmptyChest("Rare");
}

/** A key as the page makes one per press. */
export const pressKey = () => crypto.randomUUID();

export async function jobRow(id: string): Promise<BulkJobRow> {
	const row = await BulkJobModel.findById(id).lean<BulkJobRow>();
	if (!row) {
		throw new Error("no such job");
	}
	return row;
}

/** Claims the next due job, as a worker does. */
export async function mustClaim(): Promise<BulkJobRow> {
	const claim = await claimJob();
	if (!claim) {
		throw new Error("no job is due");
	}
	return claim;
}

/** Works off one group of the next due job and lets go of it. */
export async function workOneGroup(): Promise<void> {
	const stop = new AbortController();
	await workJob(await mustClaim(), {
		onResults: () => stop.abort(),
		signal: stop.signal,
	});
}

/** Lets the claim of a job run out, as when its worker died a while ago. */
export const expireClaim = (id: string) =>
	BulkJobModel.updateOne(
		{ _id: id },
		{ $set: { lockedUntil: new Date(Date.now() - 1000) } }
	);

/** What the job says it gave: all copies, those of normal drops, the items. */
export async function dropsOf(id: string) {
	const rows = await BulkJobDropModel.find({ jobId: id }).lean();
	const total = (list: typeof rows) =>
		list.reduce((sum, { count }) => sum + count, 0);
	return {
		copies: total(rows),
		itemIds: rows.map(({ item }) => String(item.itemId)),
		normal: total(rows.filter(({ bonus }) => !bonus)),
	};
}

/** Copies of `itemIds` the player has. */
export const ownedOf = (
	userId: ObjectId | string,
	itemIds: readonly (ObjectId | string)[]
) =>
	InventoryItemModel.countDocuments({
		itemId: { $in: itemIds.map(String) },
		userId,
	});
