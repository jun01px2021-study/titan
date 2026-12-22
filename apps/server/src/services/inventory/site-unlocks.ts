// Looks bought before site items were inventory items (#933), and looks still
// bought through the Loadout: the unlock row becomes a copy in the player's
// inventory at the price they paid. Each row is claimed (`itemisedAt`) in the
// transaction that creates its copy, so it gives one copy however often or
// from how many places this runs. Rows whose store item is not in the
// catalogue yet wait, and still count as owned meanwhile.
import {
	FlairUnlockModel,
	type mongoose,
	ProfileModel,
	WardrobeUnlockModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { type ClientSession, grantItems, type Owner } from "./items";
import { siteStoreItems } from "./site-items";

type ObjectId = mongoose.Types.ObjectId;

/** Rows of each kind turned into items per run. */
const BATCH = 500;

/** Bought long ago, so it is no news for the drops feed. */
const CAUSE = { feed: false, origin: "shop" } as const;

interface UnlockRow {
	_id: ObjectId;
	itemId: string;
	priceCents?: number | null;
}

/** One unlock into one copy; false when another run was first. */
const itemise = (
	owner: Owner,
	storeItemId: ObjectId,
	row: UnlockRow,
	claim: (session: ClientSession) => Promise<{ modifiedCount: number }>
): Promise<boolean> =>
	withTransaction(async (session) => {
		if ((await claim(session)).modifiedCount === 0) {
			return false;
		}
		await grantItems(owner, storeItemId, 1, session, {
			cause: CAUSE,
			paidPrice: row.priceCents ?? 0,
		});
		return true;
	});

/** Bought Flair into inventory items: one player's, or everyone's. */
export async function itemiseFlairUnlocks(steamId?: string): Promise<number> {
	const items = await siteStoreItems("flair");
	const rows = await FlairUnlockModel.find({
		itemId: { $in: [...items.keys()] },
		itemisedAt: null,
		...(steamId ? { steamId } : {}),
	})
		.sort({ _id: 1 })
		.limit(BATCH)
		.lean<(UnlockRow & { steamId: string })[]>();
	const profiles = await ProfileModel.find(
		{ steamId: { $in: rows.map((row) => row.steamId) } },
		{ steamId: 1, userId: 1 }
	).lean<{ steamId: string; userId?: ObjectId }[]>();
	const users = new Map(profiles.map((p) => [p.steamId, p.userId]));
	let done = 0;
	for (const row of rows) {
		const userId = users.get(row.steamId);
		const storeItemId = items.get(row.itemId);
		if (!(userId && storeItemId)) {
			continue;
		}
		// biome-ignore lint/performance/noAwaitInLoops: one short transaction per row, so one failure undoes one row
		const made = await itemise(
			{ steamId: row.steamId, userId },
			storeItemId,
			row,
			(session) =>
				FlairUnlockModel.updateOne(
					{ _id: row._id, itemisedAt: null },
					{ $set: { itemisedAt: new Date() } },
					{ session }
				)
		);
		done += made ? 1 : 0;
	}
	return done;
}

/** Unlocked Wardrobe cosmetics into inventory items, the same way. */
export async function itemiseWardrobeUnlocks(
	forUser?: string | ObjectId
): Promise<number> {
	const items = await siteStoreItems("wardrobe");
	const rows = await WardrobeUnlockModel.find({
		itemId: { $in: [...items.keys()] },
		itemisedAt: null,
		...(forUser ? { userId: forUser } : {}),
	})
		.sort({ _id: 1 })
		.limit(BATCH)
		.lean<(UnlockRow & { userId: ObjectId })[]>();
	const profiles = await ProfileModel.find(
		{ userId: { $in: rows.map((row) => row.userId) } },
		{ steamId: 1, userId: 1 }
	).lean<{ steamId?: string; userId: ObjectId }[]>();
	const steamIds = new Map(profiles.map((p) => [String(p.userId), p.steamId]));
	let done = 0;
	for (const row of rows) {
		const steamId = steamIds.get(String(row.userId));
		const storeItemId = items.get(row.itemId);
		if (!(steamId && storeItemId)) {
			continue;
		}
		// biome-ignore lint/performance/noAwaitInLoops: one short transaction per row, so one failure undoes one row
		const made = await itemise(
			{ steamId, userId: row.userId },
			storeItemId,
			row,
			(session) =>
				WardrobeUnlockModel.updateOne(
					{ _id: row._id, itemisedAt: null },
					{ $set: { itemisedAt: new Date() } },
					{ session }
				)
		);
		done += made ? 1 : 0;
	}
	return done;
}
