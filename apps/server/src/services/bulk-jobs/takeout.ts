// Bulk job "takeout" (#1821): each chosen entry of the collection book gives
// its copy back exactly as by hand (inventory/collection.ts). One that is not
// in the book any more, or never kept its copy, is skipped with the reason.
import { DomainError } from "@hype/contracts/errors";
import { unusualView } from "@hype/contracts/unusual-effect-list";
import { InventoryItemModel } from "@hype/db";

import { takeOutOfCollection } from "../inventory/collection";
import { nextOfList } from "./pick";
import type { BulkGain, BulkHandler } from "./types";

export const takeoutHandler: BulkHandler = {
	// One that is refused must not hold the others back.
	groupSize: 1,
	paid: false,
	picker: () => (job, want) => Promise.resolve(nextOfList(job, want)),
	refused: (error): error is DomainError =>
		error instanceof DomainError && error.status < 500,
	async work(_job, owner, slotIds, session) {
		const gains: BulkGain[] = [];
		for (const slotId of slotIds) {
			// biome-ignore lint/performance/noAwaitInLoops: one transaction runs one query at a time
			const { id, item } = await takeOutOfCollection(owner, slotId, {
				session,
			});
			const copy = await InventoryItemModel.findById(
				id,
				{ level: 1, shiny: 1, unusual: 1 },
				{ session }
			).lean();
			gains.push({
				item,
				level: copy?.level ?? null,
				shiny: copy?.shiny,
				unusual: unusualView(copy?.unusual),
			});
		}
		return { gains };
	},
};
