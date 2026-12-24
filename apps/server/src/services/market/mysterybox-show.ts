// Bundles that were put up for sale before their items were in view. Each is
// paused: nobody sees or buys it until its seller agrees to show what is in it
// or takes the items back. The seller is asked once.
import { BankItemModel, MysteryboxItemModel, MysteryboxModel } from "@hype/db";
import { Effect } from "effect";

import { fromPromise } from "../../lib/effect/promise";
import { runPromise } from "../../lib/effect/runtime";
import { transaction } from "../../lib/effect/services";
import { ITEM_WRAPPED } from "../inventory/wrapped";
import {
	type Actor,
	type Id,
	marketFail,
	notifyEffect,
	type ObjectId,
	toObjectId,
} from "./common";
import type { BoxLean } from "./mysterybox-list";

/** The seller agrees: everybody sees the items, and the bundle is for sale again. */
export const showContentsEffect = Effect.fn("market.showContents")(function* (
	actor: Actor,
	boxId: Id
) {
	return yield* transaction((session) =>
		Effect.gen(function* () {
			const box = yield* fromPromise(() =>
				MysteryboxModel.findOneAndUpdate(
					{
						_id: toObjectId(boxId),
						sellerId: actor.userId,
						status: "active",
					},
					{ $set: { contentsShown: true } },
					{ session }
				).lean<BoxLean>()
			);
			if (!box) {
				return yield* marketFail(
					404,
					"NOT_FOUND",
					"That bundle is not for sale."
				);
			}
			const rows = yield* fromPromise(() =>
				MysteryboxItemModel.find(
					{ boxId: box._id },
					{ bankItemId: 1 },
					{ session }
				).lean()
			);
			const present = yield* fromPromise(() =>
				BankItemModel.exists({
					_id: { $in: rows.map((r) => r.bankItemId) },
					wrap: { $ne: null },
				}).session(session)
			);
			if (present) {
				return yield* marketFail(
					409,
					ITEM_WRAPPED,
					"There is a wrapped present in this bundle. Take the items back and unwrap it first."
				);
			}
			return { id: String(box._id) };
		})
	);
});

export const showContents = (actor: Actor, boxId: Id) =>
	runPromise(showContentsEffect(actor, boxId));

const PAUSED = {
	askedAt: null,
	contentsShown: { $ne: true },
	status: "active",
} as const;

/** Ask the seller of one paused bundle; false when they were asked already. */
const askSeller = (boxId: ObjectId, at: Date) =>
	transaction((session) =>
		Effect.gen(function* () {
			const box = yield* fromPromise(() =>
				MysteryboxModel.findOneAndUpdate(
					{ _id: boxId, ...PAUSED },
					{ $set: { askedAt: at } },
					{ session }
				).lean<BoxLean>()
			);
			if (!box) {
				return false;
			}
			yield* notifyEffect(
				[
					{
						category: "market",
						message: `Mystery boxes are now Bundles, and buyers see every item before they pay. "${box.name}" is paused until you choose: show what is in it, or take the items back.`,
						payload: { boxId: String(box._id), href: "/market/bundles" },
						recipientId: box.sellerId,
						title: "Your mystery box is paused",
						type: "market.mysterybox.paused",
					},
				],
				session
			);
			return true;
		})
	);

/** Ask every seller of a paused bundle who was not asked yet. */
export async function askPausedSellers(
	at: Date
): Promise<{ asked: number; paused: number }> {
	const boxes = await MysteryboxModel.find(PAUSED, { _id: 1 }).lean<
		{ _id: ObjectId }[]
	>();
	let asked = 0;
	for (const { _id } of boxes) {
		// biome-ignore lint/performance/noAwaitInLoops: one small transaction at a time
		if (await runPromise(askSeller(_id, at))) {
			asked += 1;
		}
	}
	const paused = await MysteryboxModel.countDocuments({
		contentsShown: { $ne: true },
		status: "active",
	});
	return { asked, paused };
}
