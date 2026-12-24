// Bulk job "collection" (Auto slot, #1772): each confirmed copy goes into the
// collection book exactly as by hand (inventory/collection.ts), one per
// transaction. The rules of the preview are checked again in there; a copy
// that no longer fits is skipped and named, never swapped for another.
import type { BulkDetail } from "@hype/contracts/bulk-jobs";
import type { AutoSlotSkipped } from "@hype/contracts/collection-auto-slot";
import { AUTO_SLOT_NEVER } from "@hype/contracts/collection-auto-slot";
import { DomainError } from "@hype/contracts/errors";
import { unusualView } from "@hype/contracts/unusual-effect-list";

import { assertStillFree } from "../inventory/auto-slot-rules";
import { toItemDefView } from "../inventory/catalog";
import { storeCatalog } from "../inventory/catalog-cache";
import { slotIntoCollection } from "../inventory/collection";
import { nextOfList } from "./pick";
import type { BulkGain, BulkHandler, BulkJobRow } from "./types";

/** The strictest rules, should a job ever lack its own. */
const STRICT = { moreThan: 1, never: [...AUTO_SLOT_NEVER] };

type Slotted = Extract<BulkDetail, { kind: "collection" }>;

const soFar = ({ detail }: BulkJobRow): Slotted =>
	detail?.kind === "collection"
		? detail
		: { kind: "collection", skipped: [], xp: 0 };

/** The item of a skipped copy as the player confirmed it: it may be gone. */
async function skippedItem(
	{ pick }: BulkJobRow,
	inventoryId: string
): Promise<AutoSlotSkipped["item"] | null> {
	const at = (pick?.ids ?? []).findIndex((id) => String(id) === inventoryId);
	const itemId = pick?.itemIds?.[at];
	const item = itemId && (await storeCatalog()).get(String(itemId));
	if (!item) {
		return null;
	}
	const { image, name, quality } = toItemDefView(item);
	return { image, itemId: item.id, name, quality };
}

export const collectionHandler: BulkHandler = {
	// Each slot writes a lot (book, history, XP) and stays on its own.
	groupSize: 1,
	paid: false,
	picker: () => (job, want) => Promise.resolve(nextOfList(job, want)),
	refused: (error): error is DomainError =>
		error instanceof DomainError && error.status < 500,
	async skipped(job, inventoryId, { message }) {
		const detail = soFar(job);
		const item = await skippedItem(job, inventoryId);
		return item
			? { ...detail, skipped: [...detail.skipped, { item, reason: message }] }
			: detail;
	},
	async work(job, owner, inventoryIds, session) {
		const gains: BulkGain[] = [];
		let xp = 0;
		for (const inventoryId of inventoryIds) {
			// biome-ignore lint/performance/noAwaitInLoops: one transaction runs one query at a time
			const copy = await assertStillFree(
				owner,
				inventoryId,
				job.pick?.rules ?? STRICT,
				session
			);
			const { item, reward } = await slotIntoCollection(owner, inventoryId, {
				session,
			});
			xp += reward;
			gains.push({
				item,
				level: copy.level ?? null,
				shiny: copy.shiny,
				unusual: unusualView(copy.unusual),
			});
		}
		const detail = soFar(job);
		return { detail: { ...detail, xp: detail.xp + xp }, gains };
	},
};
