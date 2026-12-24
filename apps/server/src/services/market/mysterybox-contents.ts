// What a bundle holds or held (./mysterybox-list.ts says who sees it).
import type { BoxContent } from "@hype/contracts/market";
import { MysteryboxItemModel } from "@hype/db";
import { Effect } from "effect";

import { fromPromise } from "../../lib/effect/promise";
import { heldCopies } from "../inventory/item-copies";
import { asCopy, type Id, loadItemViewsEffect, type ObjectId } from "./common";

/** The items of each bundle in their order; `max`: only the first ones. */
export const boxesContents = Effect.fnUntraced(function* (
	boxIds: readonly ObjectId[],
	viewerId: Id | null,
	max = Number.POSITIVE_INFINITY
) {
	const all = yield* fromPromise(() =>
		MysteryboxItemModel.find({ boxId: { $in: boxIds } })
			.sort({ boxId: 1, position: 1 })
			.lean()
	);
	const taken = new Map<string, number>();
	const rows = all.filter((r) => {
		const n = (taken.get(String(r.boxId)) ?? 0) + 1;
		taken.set(String(r.boxId), n);
		return n <= max;
	});
	const [items, copies] = yield* Effect.all(
		[
			loadItemViewsEffect(rows.flatMap((r) => (r.itemId ? [r.itemId] : []))),
			// The held row stays after the sale, with the copy's own fields.
			fromPromise(() =>
				heldCopies(
					rows.map((r) => r.bankItemId),
					viewerId
				)
			),
		],
		{ concurrency: "unbounded" }
	);
	const contents = new Map<string, BoxContent[]>();
	for (const r of rows) {
		const list = contents.get(String(r.boxId)) ?? [];
		list.push({
			id: String(r.bankItemId),
			item: asCopy(
				items.get(String(r.itemId)),
				copies.get(String(r.bankItemId))
			),
			position: r.position ?? 0,
		});
		contents.set(String(r.boxId), list);
	}
	return contents;
});

export const boxContents = Effect.fnUntraced(function* (
	boxId: ObjectId,
	viewerId: Id | null
) {
	const contents = yield* boxesContents([boxId], viewerId);
	return contents.get(String(boxId)) ?? [];
});
