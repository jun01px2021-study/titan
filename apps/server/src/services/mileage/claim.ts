// Claims a look for Mileage (#326). The cost comes from the fixed list in
// `@hype/contracts/mileage`, never from the request. The points, the look and
// the ledger entry are one transaction. The look is an unlock row with source
// "mileage", which never becomes a copy in the inventory (../flair/
// kept-looks.ts): it is worn like any other, and cannot be sold or traded.
import { findMileageReward } from "@hype/contracts/mileage";
import type { MileageClaim } from "@hype/contracts/mileage-api";
import {
	FlairUnlockModel,
	MileageBalanceModel,
	MileageEntryModel,
} from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { withTransaction } from "@hype/db/lib/tx";

import { MILEAGE_LOOK_SOURCE } from "../flair/kept-looks";
import { ownsFlair } from "../flair/ownership";
import {
	MileageError,
	notEnoughMileage,
	rewardNotFound,
	rewardOwned,
} from "./errors";
import type { MileagePlayer } from "./settle";

const claimKey = (requestId: string) => `reward:${requestId}`;

/** The answer this request got before, or null. */
async function replayOf(
	{ userId }: MileagePlayer,
	requestId: string
): Promise<MileageClaim | null> {
	const entry = await MileageEntryModel.findOne(
		{ key: claimKey(requestId), userId },
		{ balanceAfter: 1, delta: 1, itemId: 1 }
	).lean<{ balanceAfter: number; delta: number; itemId?: string }>();
	return entry
		? {
				balance: entry.balanceAfter,
				cost: -entry.delta,
				itemId: entry.itemId ?? "",
				replayed: true,
			}
		: null;
}

/**
 * Spend Mileage on a look. Not on the list: 404 MILEAGE_REWARD_NOT_FOUND.
 * Owned already: 409 MILEAGE_REWARD_OWNED. Too few points: 400
 * NOT_ENOUGH_MILEAGE. A retry of the same request answers the first claim
 * again. Nothing is written on any refusal.
 */
export async function claimMileageReward(
	player: MileagePlayer,
	itemId: string,
	requestId: string
): Promise<MileageClaim> {
	const reward = findMileageReward(itemId);
	if (!reward) {
		throw rewardNotFound();
	}
	const { steamId, userId } = player;
	const { cost } = reward;
	const replay = await replayOf(player, requestId);
	if (replay) {
		return replay;
	}
	try {
		return await withTransaction(async (session) => {
			if (await ownsFlair(steamId, itemId, session)) {
				throw rewardOwned();
			}
			const after = await MileageBalanceModel.findOneAndUpdate(
				{ balance: { $gte: cost }, userId },
				{ $inc: { balance: -cost, spent: cost } },
				{ returnDocument: "after", session }
			).lean<{ balance: number }>();
			if (!after) {
				throw notEnoughMileage();
			}
			// The unlock of a copy since sold or traded makes room for this one.
			await FlairUnlockModel.deleteOne(
				{ itemId, itemisedAt: { $ne: null }, steamId },
				{ session }
			);
			await FlairUnlockModel.create(
				[{ itemId, requestId, source: MILEAGE_LOOK_SOURCE, steamId }],
				{ session }
			);
			await MileageEntryModel.create(
				[
					{
						balanceAfter: after.balance,
						delta: -cost,
						itemId,
						key: claimKey(requestId),
						kind: "reward",
						steamId,
						userId,
					},
				],
				{ session }
			);
			return { balance: after.balance, cost, itemId, replayed: false };
		});
	} catch (error) {
		// Two claims at once: the other one was first. The same request answers
		// it again, another request finds the look owned.
		const taken = isDuplicateKeyError(error);
		if (taken || error instanceof MileageError) {
			const again = await replayOf(player, requestId);
			if (again) {
				return again;
			}
		}
		throw taken ? rewardOwned() : error;
	}
}
