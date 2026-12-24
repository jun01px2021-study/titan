// The monthly Titan+ chest (#371): every member gets a Legendary chest, once
// per Titan+ month (31 days). `Profile.plusChestAt` is when the last one was
// given. The hourly job moves it in the same transaction as the chest, so two
// runs at once, or a run that starts over, never pay a month twice.
//
// - A new member gets the first chest within the hour, then one every 31 days
//   while Titan+ runs. Ending it and coming back does not bring the next one
//   forward.
// - The free trial alone gives none: a free week is not a month of Titan+.
// - Lifetime members and staff, who have Titan+ with their role, get one.
// - A banned or deleted account is passed over. If the ban ends while Titan+
//   still runs, the chest comes then.
import {
	type mongoose,
	PLUS_MONTH_MS,
	ProfileModel,
	StoreItemModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { CHEST_ITEM_IDS } from "../game/economy/levelup";
import { itemRefs, recordFound } from "../inventory/found";
import { grantItems } from "../inventory/items";
import { skipsOf } from "../progression/seasons/rewards";
import { isLifetime } from "./plus";
import { type LoyaltyRecords, loadLoyaltyRecords } from "./plus-loyalty";

type ObjectId = mongoose.Types.ObjectId;

/** The chest a month of Titan+ gives. */
const PLUS_CHEST = "Legendary";

interface Member {
	plusUntil: Date;
	steamId: string;
	userId: ObjectId;
}

export interface PlusChestRun {
	/** Members whose chest was due. */
	due: number;
	errors: string[];
	/** The catalogue has no Legendary chest, so nobody was paid. */
	missing: boolean;
	paid: number;
	/** Free trials, banned and deleted accounts. */
	skipped: number;
}

/** Members whose last chest is a month old, or who never got one. */
const dueFilter = (now: Date) => ({
	$or: [
		{ plusChestAt: null },
		{ plusChestAt: { $lte: new Date(now.getTime() - PLUS_MONTH_MS) } },
	],
	plusUntil: { $gt: now },
});

/** Titan+ that is more than the free trial: time of their own, a role, for life. */
export const isPlusMember = (r: LoyaltyRecords): boolean =>
	r.perkUntil !== null || r.grantedMs > r.removedMs || isLifetime(r.plusUntil);

/** Give one member the chest. False when another run gave it first. */
const payMember = (
	{ steamId, userId }: Member,
	chestId: ObjectId,
	now: Date
): Promise<boolean> =>
	withTransaction(async (session) => {
		const claimed = await ProfileModel.updateOne(
			{ ...dueFilter(now), userId },
			{ $set: { plusChestAt: now } },
			{ session }
		);
		if (claimed.modifiedCount === 0) {
			return false;
		}
		const ids = await grantItems({ steamId, userId }, chestId, 1, session, {
			cause: {
				activity: "titan-plus",
				// Part of the membership, not a drop.
				feed: false,
				origin: "reward",
				ref: { id: `${userId}:${now.toISOString()}`, type: "PlusChest" },
			},
		});
		await recordFound(
			{
				earned: { kind: "titan-plus" },
				method: "reward",
				notice: () => ({
					message:
						"Your Legendary chest for this month of Titan+ is in your inventory.",
					title: "Monthly Titan+ chest",
					type: "plus.chest",
				}),
				recipients: [{ refs: itemRefs(ids, chestId), steamId, userId }],
			},
			session,
			now
		);
		return true;
	});

/** Give every member the chest that is due. One that fails stops no other. */
export async function payPlusChests(
	now = new Date(),
	signal?: AbortSignal
): Promise<PlusChestRun> {
	const run: PlusChestRun = {
		due: 0,
		errors: [],
		missing: false,
		paid: 0,
		skipped: 0,
	};
	const members = await ProfileModel.find(dueFilter(now), {
		plusUntil: 1,
		steamId: 1,
		userId: 1,
	})
		.sort({ plusUntil: 1, _id: 1 })
		.lean<Member[]>();
	run.due = members.length;
	if (members.length === 0) {
		return run;
	}
	const chest = await StoreItemModel.findOne(
		{ legacyId: CHEST_ITEM_IDS[PLUS_CHEST] },
		{ _id: 1 }
	).lean<{ _id: ObjectId }>();
	if (!chest) {
		return { ...run, missing: true };
	}
	const skips = await skipsOf(
		members.map((m, i) => ({
			rank: i + 1,
			steamId: m.steamId,
			userId: m.userId,
		})),
		now
	);
	for (const member of members) {
		if (signal?.aborted) {
			break;
		}
		const skip = skips.get(String(member.userId));
		// Left out of the seasons is no reason to miss the chest.
		if (skip === "banned" || skip === "deleted") {
			run.skipped += 1;
			continue;
		}
		try {
			const records =
				// biome-ignore lint/performance/noAwaitInLoops: one member at a time keeps the hourly run light
				await loadLoyaltyRecords(member.userId, member.plusUntil, now);
			if (!isPlusMember(records)) {
				run.skipped += 1;
			} else if (await payMember(member, chest._id, now)) {
				run.paid += 1;
			}
		} catch (error) {
			run.errors.push(error instanceof Error ? error.message : String(error));
		}
	}
	return run;
}
