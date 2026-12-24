// The one-time job of the Poses price (#1968): an animated avatar cost $150
// and costs $60 as a moving pose. Its shop items get the new price and every
// player who paid the old one gets the difference back in credits.
//
// Safe to run again and by two servers at once: each payment writes its own
// marker in the transaction that pays it, so no purchase is paid back twice.
import { formatFlairCredits } from "@hype/contracts/flair-source";
import { KIND_LABEL, priceCents } from "@hype/contracts/wardrobe-catalog";
import {
	mongoose,
	ShopPurchaseModel,
	StoreItemModel,
	WardrobeUnlockModel,
} from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { withTransaction } from "@hype/db/lib/tx";
import { credit } from "@hype/db/lib/wallet";

import { notify } from "../core/notifications";
import {
	invalidateItemCaches,
	recordChange,
} from "../inventory/staff-items/audit";
import { copiesInPlay } from "../inventory/staff-items/copies";
import { automaticActor } from "../inventory/staff-items/workshop-backfill";

type ObjectId = mongoose.Types.ObjectId;

/** `data_migrations` marker of the job; `<marker>:<purchase>` is one payment. */
export const POSE_PRICES_ID = "pose-prices-1968";
export const POSE_PRICE_REASON = "Animated avatars are moving poses, #1968";
export const PRICE_BACK = "wardrobe.price-back";

const OLD_PRICE = 15_000;
const NEW_PRICE = priceCents({ kind: "avatar" });
const BACK = OLD_PRICE - NEW_PRICE;
/** A server of the old version may still sell at the old price this long
 * after the new one started, so the job looks again before it is done. */
const SETTLE_MS = 60 * 60_000;

const AVATAR = /^avatar-/;
const AVATAR_ITEM = /^Site_Wardrobe:avatar-/;
const POSE_ITEM = /^Site_Wardrobe:(?:avatar|stance|taunt)-/;

/** How stored descriptions start, and how they start now. */
const OLD_LABELS = [
	["Animated avatar. ", KIND_LABEL.avatar],
	["Stance. ", KIND_LABEL.stance],
	["Taunt loop. ", KIND_LABEL.taunt],
] as const;

export interface PosePricesReport {
	/** Credit cents paid back by this run. */
	backCents: number;
	/** False while the next run has to look again. */
	done: boolean;
	/** Purchases paid back by this run. */
	paidBack: number;
	/** Shop items that got the new price in this run. */
	priced: number;
}

interface PaidOld {
	/** The purchase, unique over unlocks and shop purchases. */
	key: string;
	ref: { id: ObjectId; type: string };
	userId: ObjectId;
}

const markers = () =>
	mongoose.connection.collection<{
		_id: string;
		at: Date;
		backCents?: number;
		paidBack?: number;
	}>("data_migrations");

/** Price and words of the shop items, once. When it was done, or null without
 * a staff account to name: the next run tries again. */
async function settleItems(): Promise<{ at: Date; priced: number } | null> {
	const _id = `${POSE_PRICES_ID}:items`;
	const before = await markers().findOne({ _id });
	if (before) {
		return { at: before.at, priced: 0 };
	}
	const actor = await automaticActor("Pose prices (automatic)");
	if (!actor) {
		return null;
	}
	const at = new Date();
	const avatars = { function: AVATAR_ITEM, price: OLD_PRICE };
	const held = new Map(
		await Promise.all(
			(await StoreItemModel.find(avatars, { _id: 1 }).lean()).map(
				async (item) =>
					[String(item._id), await copiesInPlay(item._id as ObjectId)] as const
			)
		)
	);
	const priced = await withTransaction(async (session) => {
		await markers().insertOne({ _id, at }, { session });
		for (const [old, label] of OLD_LABELS) {
			// biome-ignore lint/performance/noAwaitInLoops: one transaction, in order
			await StoreItemModel.collection.updateMany(
				{ description: { $regex: `^${old}` }, function: POSE_ITEM },
				[
					{
						$set: {
							description: {
								$replaceOne: {
									find: old,
									input: "$description",
									replacement: `${label}. `,
								},
							},
							updatedAt: at,
						},
					},
				],
				{ session }
			);
		}
		const docs = await StoreItemModel.find(avatars).session(session);
		for (const doc of docs) {
			doc.set({ price: NEW_PRICE });
			// save(), as the Item Editor does: it moves the catalog revision.
			// biome-ignore lint/performance/noAwaitInLoops: one transaction, in order
			await doc.save({ session });
			await recordChange(session, actor, {
				action: "edit",
				changes: [{ after: NEW_PRICE, before: OLD_PRICE, field: "price" }],
				item: { _id: doc._id, name: doc.name, quality: doc.quality },
				owned: held.get(String(doc._id)) ?? { copies: 0, players: 0 },
				reason: POSE_PRICE_REASON,
			});
		}
		return docs.length;
	});
	invalidateItemCaches();
	return { at, priced };
}

/** Every purchase of an avatar at the old price: in the Loadout, and in the
 * Shop (one per copy, paid back to who paid, also for a gift). */
async function paidOldPrice(): Promise<PaidOld[]> {
	const items = await StoreItemModel.find(
		{ function: AVATAR_ITEM },
		{ _id: 1 }
	).lean();
	const ids = new Set(items.map((item) => String(item._id)));
	const [unlocks, purchases] = await Promise.all([
		WardrobeUnlockModel.find(
			{ itemId: AVATAR, priceCents: OLD_PRICE },
			{ userId: 1 }
		).lean<{ _id: ObjectId; userId: ObjectId }[]>(),
		ShopPurchaseModel.find(
			{
				currency: "credits",
				items: {
					$elemMatch: {
						itemId: { $in: items.map((item) => item._id) },
						price: OLD_PRICE,
					},
				},
			},
			{ items: 1, userId: 1 }
		).lean<
			{
				_id: ObjectId;
				items: { itemId: ObjectId; price: number }[];
				userId: ObjectId;
			}[]
		>(),
	]);
	return [
		...unlocks.map(({ _id, userId }) => ({
			key: `unlock:${_id}`,
			ref: { id: _id, type: "WardrobeUnlock" },
			userId,
		})),
		...purchases.flatMap(({ _id, items: lines, userId }) =>
			lines.flatMap(({ itemId, price }, line) =>
				price === OLD_PRICE && ids.has(String(itemId))
					? [
							{
								key: `purchase:${_id}:${line}`,
								ref: { id: _id, type: "ShopPurchase" },
								userId,
							},
						]
					: []
			)
		),
	];
}

/** Pays one purchase back; false when that was done before. */
async function payBack({ key, ref, userId }: PaidOld): Promise<boolean> {
	const _id = `${POSE_PRICES_ID}:${key}`;
	if (await markers().findOne({ _id })) {
		return false;
	}
	try {
		await withTransaction(async (session) => {
			await markers().insertOne({ _id, at: new Date() }, { session });
			await credit(userId, "credits", BACK, {
				meta: { newPrice: NEW_PRICE, oldPrice: OLD_PRICE },
				reason: PRICE_BACK,
				ref,
				session,
			});
			await notify(
				{
					href: "/loadout/website",
					message: `Your moving pose costs ${formatFlairCredits(NEW_PRICE)} now. You paid ${formatFlairCredits(OLD_PRICE)}, so you got ${formatFlairCredits(BACK)} back.`,
					recipientId: userId,
					title: "Credits back for your moving pose",
					type: PRICE_BACK,
				},
				session
			);
		});
		return true;
	} catch (error) {
		// Another server paid it in the same moment.
		if (isDuplicateKeyError(error)) {
			return false;
		}
		throw error;
	}
}

/** One run of the job; null when it has finished before. */
export async function settlePosePrices(
	now = new Date()
): Promise<PosePricesReport | null> {
	if (await markers().findOne({ _id: POSE_PRICES_ID })) {
		return null;
	}
	const items = await settleItems();
	if (!items) {
		return { backCents: 0, done: false, paidBack: 0, priced: 0 };
	}
	let paidBack = 0;
	for (const purchase of await paidOldPrice()) {
		// biome-ignore lint/performance/noAwaitInLoops: a handful, one transaction each
		paidBack += (await payBack(purchase)) ? 1 : 0;
	}
	const done =
		paidBack === 0 && now.getTime() - items.at.getTime() >= SETTLE_MS;
	if (done) {
		const all = await markers().countDocuments({
			_id: { $regex: `^${POSE_PRICES_ID}:(?:unlock|purchase):` },
		});
		await markers().updateOne(
			{ _id: POSE_PRICES_ID },
			{ $setOnInsert: { at: now, backCents: all * BACK, paidBack: all } },
			{ upsert: true }
		);
	}
	return {
		backCents: paidBack * BACK,
		done,
		paidBack,
		priced: items.priced,
	};
}
