// One-time step (#1751): Santa Hat 2026 is a reward of the Smissmas 2026 pack,
// next to its year of Titan Plus, and nothing counts contracts turned in any
// more. The pack that is live was made without the hat, so this
// - puts the hat in its set bonus and in its text;
// - gives the hat once to everyone who had finished the pack. A player who has
//   it keeps the one they have (game/challenges-contracts/payout.ts);
// - switches off the old campaign "Smissmas 2026: Santa Hat" (five contracts);
// - takes the season tag off the contracts.
// The `challenges-santa-hat-to-pack` job runs it (jobs/pkg-challenges.ts). A
// marker in `data_migrations` ends it, written by the first run that found
// nothing left to do: while a release rolls out, an old server can still
// finish a pack without the hat, and the next run gives it.
import {
	ChallengeModel,
	ChallengeSetModel,
	ChallengeSetRewardModel,
	ContractModel,
	mongoose,
	ProfileModel,
	UserChallengeModel,
} from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { withTransaction } from "@hype/db/lib/tx";

import { logEvent } from "../../lib/request-log";
import { payRewards } from "../game/challenges-contracts/payout";
import { runSiteAction } from "../game/core/site-ctx";
import { rewardItems } from "./pack-rewards";
import { SMISSMAS_2026 } from "./season-pack";

export const SANTA_HAT_MIGRATION_ID = "challenges-santa-hat-to-pack";
/** `seasonKey` of the campaign that counted contracts turned in (#1628). */
export const OLD_SANTA_HAT_KEY = "santa-hat-2026";

type Id = mongoose.Types.ObjectId;

interface Pack {
	_id: Id;
	name: string;
}

export interface SantaHatResult {
	/** Players it failed for; the next run tries them again. */
	failed: number;
	/** Legacy ids of a hat the catalogue does not have yet. */
	missing?: string[];
	/** Players who got the hat now. */
	paid: number;
	/** The old campaign went off in this run. */
	switchedOff: boolean;
	/** Contracts that lost their season tag. */
	untagged: number;
}

const markers = () =>
	mongoose.connection.collection<{ _id: string; at: Date }>("data_migrations");

/** Set once this process saw the marker, so the job stops asking. */
let done = false;

/** Tests: forget that this process saw the marker. */
export function resetSantaHatToPackMemo() {
	done = false;
}

async function finish(now: Date): Promise<void> {
	try {
		await markers().insertOne({ _id: SANTA_HAT_MIGRATION_ID, at: now });
	} catch (error) {
		// Another replica wrote it first.
		if (!isDuplicateKeyError(error)) {
			throw error;
		}
	}
	done = true;
}

/**
 * The hat into the pack's set bonus, and the old campaign off, in one
 * transaction. The write on the pack makes two replicas conflict: the second
 * one runs again and finds the hat there.
 */
const moveHat = (pack: Pack, itemId: Id): Promise<boolean> =>
	withTransaction(async (session) => {
		const has = await ChallengeSetRewardModel.findOne(
			{ itemId, setId: pack._id },
			{ _id: 1 },
			{ session }
		).lean();
		if (!has) {
			await ChallengeSetModel.updateOne(
				{ _id: pack._id },
				{ $set: { description: SMISSMAS_2026.description } },
				{ session }
			);
			await ChallengeSetRewardModel.create(
				[{ itemId, quantity: 1, setId: pack._id }],
				{ session }
			);
		}
		const off = await ChallengeSetModel.updateOne(
			{ enabled: true, seasonKey: OLD_SANTA_HAT_KEY },
			{ $set: { enabled: false } },
			{ session }
		);
		return off.modifiedCount > 0;
	});

/** Players who finished every goal of the pack. */
async function finishers(setId: Id): Promise<Id[]> {
	const goals = await ChallengeModel.countDocuments({ setId });
	if (goals === 0) {
		return [];
	}
	const rows = await UserChallengeModel.aggregate<{ _id: Id }>([
		{ $match: { setId, status: "completed", userId: { $ne: null } } },
		{ $group: { _id: "$userId", goals: { $sum: 1 } } },
		{ $match: { goals: { $gte: goals } } },
		{ $project: { _id: 1 } },
	]);
	const profiles = await ProfileModel.find(
		{ steamId: { $gt: "" }, userId: { $in: rows.map((row) => row._id) } },
		{ userId: 1 }
	).lean<{ userId: Id }[]>();
	return profiles.map((profile) => profile.userId);
}

/** The hat for one player, in one transaction; false when they have it. */
const giveHat = (userId: Id, pack: Pack, itemId: Id, now: Date) =>
	runSiteAction(
		{
			ledgerRef: { id: pack._id, type: "ChallengeSet" },
			now,
			type: "site.challenges.santaHat",
			userId,
		},
		async (ctx) => {
			const got = await payRewards(
				ctx,
				{ steamId: ctx.steamId, userId },
				[{ itemId, quantity: 1 }],
				{
					earned: {
						id: String(pack._id),
						kind: "challenge-set",
						name: pack.name,
					},
					name: pack.name,
					pot: null,
					reason: "challenges.setCompleted",
				}
			);
			return got.length > 0;
		}
	);

/** One run of the step; null once it is done, here or on another replica. */
export async function santaHatToPack(
	now = new Date(),
	signal?: AbortSignal
): Promise<SantaHatResult | null> {
	if (done) {
		return null;
	}
	if (await markers().findOne({ _id: SANTA_HAT_MIGRATION_ID })) {
		done = true;
		return null;
	}
	const pack = await ChallengeSetModel.findOne(
		{ seasonKey: SMISSMAS_2026.key },
		{ name: 1 }
	).lean<Pack>();
	if (!pack) {
		// A pack that is made from here on has the hat from the start.
		await finish(now);
		return null;
	}
	const result: SantaHatResult = {
		failed: 0,
		paid: 0,
		switchedOff: false,
		untagged: 0,
	};
	const found = await rewardItems(SMISSMAS_2026.rewards ?? []);
	if ("missing" in found) {
		return { ...result, missing: found.missing };
	}
	const itemId = found.items[0]?.itemId;
	if (!itemId) {
		throw new Error("the Smissmas 2026 pack names no hat");
	}
	result.switchedOff = await moveHat(pack, itemId);
	for (const userId of await finishers(pack._id)) {
		if (signal?.aborted) {
			return result;
		}
		try {
			// biome-ignore lint/performance/noAwaitInLoops: one short transaction per player, so one failure undoes one player
			if (await giveHat(userId, pack, itemId, now)) {
				result.paid += 1;
			}
		} catch (error) {
			result.failed += 1;
			logEvent(
				"warn",
				{ action: "challenges.santa_hat_to_pack_failed" },
				error
			);
		}
	}
	// The tag is no field of the model any more, so this goes to the collection.
	const tags = await ContractModel.collection.updateMany(
		{ season: { $exists: true } },
		{ $unset: { season: "" } }
	);
	result.untagged = tags.modifiedCount;
	const changed = result.failed + result.paid + result.untagged;
	if (changed === 0 && !result.switchedOff) {
		await finish(now);
	}
	return result;
}
