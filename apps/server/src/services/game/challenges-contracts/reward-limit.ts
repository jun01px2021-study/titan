// The limit on challenge rewards (#219): how many finished challenges pay a
// player per UTC day and per UTC week. Staff set it in the Challenge Factory
// (kept in `ContractsConfig`); no number means no limit. `completeChallenge`
// asks here in its own transaction, after it took the player's
// `ChallengeUserState` lock, so two completions never share the last place.
//
// A place is a `UserChallenge` with `rewardedAt`: written with every payout,
// also while there is no limit, so a limit set during the day counts what was
// paid before it.
import type {
	RewardAllowance,
	RewardLimits,
	RewardSpan,
	RewardSpanUse,
} from "@hype/contracts/challenge-reward-limit";
import {
	nextUtcDay,
	utcDay,
	utcWeekResetsAt,
	utcWeekStart,
} from "@hype/contracts/utc-day";
import {
	CONTRACTS_CONFIG_KEY,
	ContractsConfigModel,
	type mongoose,
	UserChallengeModel,
} from "@hype/db";
import type { ChallengeRewardLimit } from "@hype/game-contract";

import { logStaffAction, type StaffActor } from "../../admin/logs";
import { unix } from "./caps";
import { opt } from "./contract-info";

type Id = mongoose.Types.ObjectId;
type Session = mongoose.ClientSession;

/** Each limit: its field in `ContractsConfig` and its name in the staff log. */
const LIMITS = {
	perDay: {
		field: "challengeRewardsPerDay",
		name: "challenge rewards per day",
	},
	perWeek: {
		field: "challengeRewardsPerWeek",
		name: "challenge rewards per week",
	},
} as const satisfies Record<
	keyof RewardLimits,
	{ field: string; name: string }
>;

export async function rewardLimits(session?: Session): Promise<RewardLimits> {
	const doc = await ContractsConfigModel.findOne(
		{ key: CONTRACTS_CONFIG_KEY },
		{ challengeRewardsPerDay: 1, challengeRewardsPerWeek: 1 },
		opt(session)
	).lean();
	return {
		perDay: doc?.challengeRewardsPerDay ?? null,
		perWeek: doc?.challengeRewardsPerWeek ?? null,
	};
}

/** Sets the limits (null: none), with a line in the staff log. */
export async function saveRewardLimits(
	after: RewardLimits,
	actor: StaffActor,
	reason: string
): Promise<RewardLimits> {
	const before = await rewardLimits();
	const changed = (["perDay", "perWeek"] as const).filter(
		(key) => after[key] !== before[key]
	);
	if (changed.length === 0) {
		return before;
	}
	const set = changed.filter((key) => after[key] !== null);
	const unset = changed.filter((key) => after[key] === null);
	await ContractsConfigModel.updateOne(
		{ key: CONTRACTS_CONFIG_KEY },
		{
			...(set.length > 0 && {
				$set: Object.fromEntries(set.map((k) => [LIMITS[k].field, after[k]])),
			}),
			...(unset.length > 0 && {
				$unset: Object.fromEntries(unset.map((k) => [LIMITS[k].field, 1])),
			}),
		},
		{ upsert: true }
	);
	const words = changed.map(
		(key) =>
			`${LIMITS[key].name}: ${before[key] ?? "no limit"} to ${after[key] ?? "no limit"}`
	);
	await logStaffAction(actor, `changed the ${words.join(", ")} (${reason})`);
	return await rewardLimits();
}

/** The rewards of `userId` in the day and week of `at`. null: no limit is set. */
export async function rewardAllowance(
	userId: Id | string,
	at: Date,
	session?: Session
): Promise<RewardAllowance | null> {
	const { perDay, perWeek } = await rewardLimits(session);
	if (perDay === null && perWeek === null) {
		return null;
	}
	const resetsAt = utcWeekResetsAt(at);
	const paid = await UserChallengeModel.find(
		{ rewardedAt: { $gte: utcWeekStart(at), $lt: resetsAt }, userId },
		{ rewardedAt: 1 },
		opt(session)
	).lean();
	const today = utcDay(at);
	const paidToday = paid.filter(
		(row) => row.rewardedAt && utcDay(row.rewardedAt) === today
	);
	return {
		day:
			perDay === null
				? null
				: {
						limit: perDay,
						resetsAt: nextUtcDay(at).toISOString(),
						used: paidToday.length,
					},
		week:
			perWeek === null
				? null
				: {
						limit: perWeek,
						resetsAt: resetsAt.toISOString(),
						used: paid.length,
					},
	};
}

/** A limit with no place left, as the notice `challenges.completed` says it. */
export interface FullLimit {
	limit: number;
	/** Unix seconds when the next reward can be earned. */
	resetsAt: number;
	span: RewardSpan;
}

const isFull = (use: RewardSpanUse | null): use is RewardSpanUse =>
	use !== null && use.used >= use.limit;

/** The limit that stops a reward at `at`: the week first, it opens last. */
export async function fullRewardLimit(
	userId: Id,
	at: Date,
	session: Session
): Promise<FullLimit | null> {
	const allowance = await rewardAllowance(userId, at, session);
	for (const span of ["week", "day"] as const) {
		const use = allowance?.[span] ?? null;
		if (isFull(use)) {
			return {
				limit: use.limit,
				resetsAt: unix(new Date(use.resetsAt)),
				span,
			};
		}
	}
	return null;
}

/** The limit in the `challenges` section; nothing while staff set none. */
export async function sectionRewardLimit(
	userId: Id,
	now: Date
): Promise<{ rewardLimit?: ChallengeRewardLimit }> {
	const allowance = await rewardAllowance(userId, now);
	if (!allowance) {
		return {};
	}
	const { day, week } = allowance;
	return {
		rewardLimit: {
			dayLimit: day?.limit ?? 0,
			dayResetsAt: day ? unix(new Date(day.resetsAt)) : 0,
			dayUsed: day?.used ?? 0,
			weekLimit: week?.limit ?? 0,
			weekResetsAt: week ? unix(new Date(week.resetsAt)) : 0,
			weekUsed: week?.used ?? 0,
		},
	};
}
