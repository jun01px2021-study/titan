// What a mystery box holds or held, for its creator and its buyer.
import type { BoxContent } from "@hype/contracts/market";
import { MysteryboxItemModel } from "@hype/db";
import { Effect } from "effect";

import { fromPromise } from "../../lib/effect/promise";
import { heldCopies } from "../inventory/item-copies";
import { asCopy, type Id, loadItemViewsEffect, type ObjectId } from "./common";

export const boxContents = Effect.fnUntraced(function* (
	boxId: ObjectId,
	viewerId: Id | null
) {
	const rows = yield* fromPromise(() =>
		MysteryboxItemModel.find({ boxId }).sort({ position: 1 }).lean()
	);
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
	return rows.map(
		(r): BoxContent => ({
			id: String(r.bankItemId),
			item: asCopy(
				items.get(String(r.itemId)),
				copies.get(String(r.bankItemId))
			),
			position: r.position ?? 0,
		})
	);
});
