// Who is a newcomer (#178): their first game on our servers was at most
// HELPER_RULES.newcomerDays ago, by every play record we keep, the old site's
// included, and they played for a while since, idle time left out. So an
// account made only to thank somebody has to play first.
import { HELPER_RULES } from "@hype/contracts/helpers";
import {
	GamePlaytimeDayModel,
	HelperThanksModel,
	type mongoose,
	ProfileModel,
} from "@hype/db";

import { standingOf } from "../player-contracts/gates";
import { playHistory } from "../welcome-boost/history";

type ObjectId = mongoose.Types.ObjectId;

const DAY_MS = 86_400_000;
const HOUR_SECONDS = 3600;

export interface NewcomerState {
	/** They can thank a helper now. */
	can: boolean;
	/** Thanks they have left. */
	left: number;
	/** Why not, for the player; null when they can. */
	reason: string | null;
}

const hours = (seconds: number) => {
	const n = seconds / HOUR_SECONDS;
	return `${n} ${n === 1 ? "hour" : "hours"}`;
};

export const NEWCOMER_REASONS = {
	banned: "Banned accounts cannot thank helpers.",
	old: `Only newcomers can say who helped them: players whose first game on Titan was in the last ${HELPER_RULES.newcomerDays} days.`,
	play: `Play ${hours(HELPER_RULES.minPlaySeconds)} on our servers first. Idle time does not count.`,
	used: `You thanked ${HELPER_RULES.maxThanks} players, the most a newcomer can thank.`,
} as const;

/** Their days on the servers: the first one and the time played. */
async function playedDays(
	steamId: string
): Promise<{ first: string | null; seconds: number }> {
	const [row] = await GamePlaytimeDayModel.aggregate<{
		afk: number;
		first: string;
		total: number;
	}>([
		{ $match: { steamId } },
		{
			$group: {
				_id: null,
				afk: { $sum: "$afk" },
				first: { $min: "$day" },
				total: { $sum: "$total" },
			},
		},
	]);
	return row
		? { first: row.first, seconds: Math.max(0, row.total - row.afk) }
		: { first: null, seconds: 0 };
}

async function reasonNot(
	userId: ObjectId,
	used: number,
	now: Date
): Promise<string | null> {
	const profile = await ProfileModel.findOne(
		{ userId },
		{ lastPlayedAt: 1, legacyId: 1, steamId: 1 }
	).lean<{
		lastPlayedAt?: Date | null;
		legacyId?: unknown;
		steamId: string;
	} | null>();
	if (!profile) {
		return NEWCOMER_REASONS.play;
	}
	const since = new Date(now.getTime() - HELPER_RULES.newcomerDays * DAY_MS);
	const played = await playedDays(profile.steamId);
	// The days are kept longer than a newcomer is new, so most regulars are
	// known by this one read.
	const regular =
		played.first !== null && played.first < since.toISOString().slice(0, 10);
	if (
		regular ||
		(await playHistory({ ...profile, userId }, { before: since })).older
	) {
		return NEWCOMER_REASONS.old;
	}
	if ((await standingOf(userId, now))?.banned) {
		return NEWCOMER_REASONS.banned;
	}
	if (played.seconds < HELPER_RULES.minPlaySeconds) {
		return NEWCOMER_REASONS.play;
	}
	return used >= HELPER_RULES.maxThanks ? NEWCOMER_REASONS.used : null;
}

/** Whether a player can thank a helper now, and why not. */
export async function newcomerState(
	userId: ObjectId,
	now: Date
): Promise<NewcomerState> {
	const used = await HelperThanksModel.countDocuments({ newcomerId: userId });
	const reason = await reasonNot(userId, used, now);
	return {
		can: reason === null,
		left: Math.max(0, HELPER_RULES.maxThanks - used),
		reason,
	};
}
