// Looks bought before site items were inventory items (#933), and looks still
// bought through the Loadout: the unlock row becomes a copy in the player's
// inventory at the price they paid. Each row is claimed (`itemisedAt`) in the
// transaction that creates its copy, so it gives one copy however often or
// from how many places this runs. Rows whose store item is not in the
// catalogue yet wait, and still count as owned meanwhile.
//
// A season item (#1506) goes the same way: the season's campaign writes the
// row when it pays the item (../game/challenges-contracts/payout.ts), and the
// copy comes with a notification. Every other earned look (#438: battle pass,
// achievement, contracts, birthday, event) becomes a copy without one. A look
// that hours gave or Mileage claimed (../flair/kept-looks.ts) stays a row: a
// copy of it could be sold like a bought one.
import { plainText } from "@hype/contracts/colour-codes";
import { type FlairItem, findFlairItem } from "@hype/contracts/flair-catalog";
import type { ItemSource } from "@hype/contracts/item-source";
import {
	FlairUnlockModel,
	type mongoose,
	ProfileModel,
	WardrobeUnlockModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { notify } from "../core/notifications";
import { KEPT_LOOK_ROWS } from "../flair/kept-looks";
import { type ClientSession, grantItems, type Owner } from "./items";
import { siteStoreItems } from "./site-items";

type ObjectId = mongoose.Types.ObjectId;

/** Rows of each kind read at once, and about how many a run turns into items. */
const BATCH = 500;

/** Bought long ago, so it is no news for the drops feed. */
const CAUSE = { feed: false, origin: "shop" } as const;

/** Earned, or given by the site: nothing was paid. */
const GIVEN_CAUSE = { feed: false, origin: "reward" } as const;

const SEASON_CAUSE = { activity: "season", origin: "reward" } as const;

interface UnlockRow {
	_id: ObjectId;
	itemId: string;
	priceCents?: number | null;
}

type Claim = (session: ClientSession) => Promise<{ modifiedCount: number }>;

const claimFlair =
	({ _id }: UnlockRow): Claim =>
	(session) =>
		FlairUnlockModel.updateOne(
			{ _id, itemisedAt: null },
			{ $set: { itemisedAt: new Date() } },
			{ session }
		);

interface ItemiseOptions {
	/** What just paid the look, when it is known (#1963). */
	earned?: ItemSource;
	session?: ClientSession;
}

/** A season item into the inventory, and the news of it. */
async function giveSeasonItem(
	owner: Owner,
	storeItemId: ObjectId,
	{ name, season }: FlairItem,
	session: ClientSession,
	earned: ItemSource = {
		kind: "season",
		...(season ? { name: `the ${season.label} season` } : {}),
	}
): Promise<void> {
	await grantItems(owner, storeItemId, 1, session, {
		cause: { ...SEASON_CAUSE, earned },
		paidPrice: 0,
	});
	const title = plainText(name);
	await notify(
		{
			category: "activity",
			href: "/loadout/website#look",
			message: `You earned ${title} in the ${season?.label} season. It is in your inventory: put it on in your Loadout.`,
			recipientId: owner.userId,
			title: `${title} is yours`,
			type: "flair.season-reward",
		},
		session
	);
}

/** One unlock into one copy; false when another run was first. */
const itemise = (
	owner: Owner,
	storeItemId: ObjectId,
	row: UnlockRow,
	claim: Claim,
	{ earned, session }: ItemiseOptions = {}
): Promise<boolean> =>
	withTransaction(
		async (tx) => {
			if ((await claim(tx)).modifiedCount === 0) {
				return false;
			}
			const item = findFlairItem(row.itemId);
			if (item?.season) {
				await giveSeasonItem(owner, storeItemId, item, tx, earned);
				return true;
			}
			await grantItems(owner, storeItemId, 1, tx, {
				cause: row.priceCents ? CAUSE : GIVEN_CAUSE,
				paidPrice: row.priceCents ?? 0,
			});
			return true;
		},
		{ session }
	);

/**
 * The season item a player earned just now, into their inventory in the
 * caller's transaction. False when the catalogue does not have the item yet:
 * the job turns the row into a copy later. `earned`: what paid it.
 */
export async function itemiseEarnedFlair(
	owner: Owner,
	itemId: string,
	session?: ClientSession,
	earned?: ItemSource
): Promise<boolean> {
	const items = await siteStoreItems("flair", [itemId], session);
	const storeItemId = items.get(itemId);
	const row = await FlairUnlockModel.findOne(
		{
			$nor: KEPT_LOOK_ROWS,
			itemId,
			itemisedAt: null,
			steamId: owner.steamId,
		},
		null,
		{ session }
	).lean<UnlockRow>();
	if (!(storeItemId && row)) {
		return false;
	}
	return await itemise(owner, storeItemId, row, claimFlair(row), {
		earned,
		session,
	});
}

type FlairRow = UnlockRow & { steamId: string };

/** One page of Flair rows into copies; rows without an account wait. */
async function itemiseFlairRows(
	rows: readonly FlairRow[],
	items: ReadonlyMap<string, ObjectId>
): Promise<number> {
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
			claimFlair(row)
		);
		done += made ? 1 : 0;
	}
	return done;
}

/** Bought and earned Flair into inventory items: one player's, or everyone's. */
export async function itemiseFlairUnlocks(steamId?: string): Promise<number> {
	const items = await siteStoreItems("flair");
	let after: ObjectId | null = null;
	let done = 0;
	while (done < BATCH) {
		// biome-ignore lint/performance/noAwaitInLoops: page after page, so rows that must wait never hold up the ones behind them
		const rows: FlairRow[] = await FlairUnlockModel.find({
			$nor: KEPT_LOOK_ROWS,
			itemId: { $in: [...items.keys()] },
			itemisedAt: null,
			...(after ? { _id: { $gt: after } } : {}),
			...(steamId ? { steamId } : {}),
		})
			.sort({ _id: 1 })
			.limit(BATCH)
			.lean<FlairRow[]>();
		done += await itemiseFlairRows(rows, items);
		after = rows.at(-1)?._id ?? null;
		if (rows.length < BATCH) {
			break;
		}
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
