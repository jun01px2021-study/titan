// The monthly Titan+ rewards: every member gets a Legendary chest (#371) and a
// Pet Egg (#2012), once per Titan+ month (31 days). `Profile.plusChestAt` is
// when the last ones were given. The hourly job moves it in the same
// transaction as both items, so two runs at once, or a run that starts over,
// never pay a month twice. Months from before the egg are not paid again: the
// first egg comes with the next chest.
//
// - A new member gets the first ones within the hour, then one every 31 days
//   while Titan+ runs. Ending it and coming back does not bring the next
//   ones forward.
// - The free trial alone gives none: a free week is not a month of Titan+.
// - Lifetime members and staff, who have Titan+ with their role, get them.
// - A banned or deleted account is passed over. If the ban ends while Titan+
//   still runs, they come then.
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
import { PET_EGG_ID } from "../inventory/pet-items";
import { skipsOf } from "../progression/seasons/rewards";
import { isLifetime } from "./plus";
import { type LoyaltyRecords, loadLoyaltyRecords } from "./plus-loyalty";

type ObjectId = mongoose.Types.ObjectId;

/** The chest a month of Titan+ gives. */
const PLUS_CHEST = "Legendary";

/** The two items of a month. */
interface Rewards {
	chestId: ObjectId;
	eggId: ObjectId;
}

interface Member {
	plusUntil: Date;
	steamId: string;
	userId: ObjectId;
}

export interface PlusChestRun {
	/** Members whose chest and egg were due. */
	due: number;
	errors: string[];
	/** The catalogue has no Legendary chest or no Pet Egg, so nobody was paid. */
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

/** The chest and the egg, or null when the catalogue misses one of them. */
async function loadRewards(): Promise<Rewards | null> {
	const find = (legacyId: number) =>
		StoreItemModel.findOne({ legacyId }, { _id: 1 }).lean<{ _id: ObjectId }>();
	const [chest, egg] = await Promise.all([
		find(CHEST_ITEM_IDS[PLUS_CHEST]),
		find(PET_EGG_ID),
	]);
	return chest && egg ? { chestId: chest._id, eggId: egg._id } : null;
}

/** Give one member the chest and the egg. False when another run gave them first. */
const payMember = (
	{ steamId, userId }: Member,
	{ chestId, eggId }: Rewards,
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
		const owner = { steamId, userId };
		const cause = {
			activity: "titan-plus",
			// Part of the membership, not a drop.
			feed: false,
			origin: "reward",
			ref: { id: `${userId}:${now.toISOString()}`, type: "PlusChest" },
		} as const;
		const chests = await grantItems(owner, chestId, 1, session, { cause });
		const eggs = await grantItems(owner, eggId, 1, session, { cause });
		await recordFound(
			{
				earned: { kind: "titan-plus" },
				method: "reward",
				notice: () => ({
					message:
						"Your Legendary chest and Pet Egg for this month of Titan+ are in your inventory.",
					title: "Monthly Titan+ chest and egg",
					type: "plus.chest",
				}),
				recipients: [
					{
						...owner,
						refs: [...itemRefs(chests, chestId), ...itemRefs(eggs, eggId)],
					},
				],
			},
			session,
			now
		);
		return true;
	});

/** Give every member what is due. One that fails stops no other. */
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
	const rewards = await loadRewards();
	if (!rewards) {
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
		// Left out of the seasons is no reason to miss them.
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
			} else if (await payMember(member, rewards, now)) {
				run.paid += 1;
			}
		} catch (error) {
			run.errors.push(error instanceof Error ? error.message : String(error));
		}
	}
	return run;
}
