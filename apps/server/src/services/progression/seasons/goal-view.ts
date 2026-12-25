// The season's community goal as the Community contract page shows it (#532):
// the meter and the top players are the same for everyone and cached for a
// minute; "Your part" is read for the signed-in player.
import { plainPlayerName } from "@hype/contracts/colour-codes";
import {
	type CommunityContributor,
	SEASON_GOAL_BOOST,
	SEASON_GOAL_MILESTONES,
	SEASON_GOAL_TRACKS,
	SEASON_QUALIFY_HOURS,
	type SeasonGoalAmounts,
	type SeasonGoalData,
	seasonGoalPercent,
} from "@hype/contracts/season-goal";
import {
	mongoose,
	SeasonGoalModel,
	SeasonGoalRewardModel,
	SeasonPlayerModel,
} from "@hype/db";

import { communityBonusView } from "../../challenges/community-bonus";
import { userViews } from "../../challenges/views";
import { cached } from "../../stats/cache";
import { seasonExcludedIds, withoutExcluded } from "./excluded";
import { type StoredSeasonGoal, seasonGoalTotals, trackSum } from "./goal";
import { LIVE_TTL_MS } from "./leaderboard";
import { seasonAtTime } from "./seasons";

type Id = mongoose.Types.ObjectId;

const TOP = 10;
/** Points of a player: 10,000 of them are the whole goal. */
const GOAL_POINTS = 10_000;

/** The players who added most, over all three tracks. */
async function topOf(
	season: number,
	goals: SeasonGoalAmounts,
	excluded: Id[]
): Promise<CommunityContributor[]> {
	const shares = SEASON_GOAL_TRACKS.map((t) => ({
		$divide: [trackSum(t.stats), goals[t.id]],
	}));
	const rows = await SeasonPlayerModel.aggregate<{
		points: number;
		userId: Id;
	}>([
		{ $match: { season, ...withoutExcluded(excluded) } },
		{
			$project: {
				points: {
					$round: [
						{ $multiply: [{ $add: shares }, GOAL_POINTS / shares.length] },
						0,
					],
				},
				userId: 1,
			},
		},
		{ $match: { points: { $gt: 0 } } },
		{ $sort: { points: -1, _id: 1 } },
		{ $limit: TOP },
	]);
	const users = await userViews(rows.map((r) => r.userId));
	return rows.map(({ points, userId }, i) => {
		const user = users.get(String(userId));
		return {
			amount: points,
			avatarUrl: user?.avatar ?? null,
			...(user?.steamId ? { href: `/u/${user.steamId}` } : {}),
			name: plainPlayerName(user?.name) || "Unknown player",
			rank: i + 1,
		};
	});
}

/** The end of the 60% boost, while its event runs. */
async function boostUntil(
	goal: StoredSeasonGoal,
	now: Date
): Promise<string | null> {
	const boost = SEASON_GOAL_MILESTONES.find((m) => m.chest === null);
	const at = goal.reached.find((r) => r.percent === boost?.percent)?.at;
	if (!at) {
		return null;
	}
	const bonus = await communityBonusView({
		_id: goal._id,
		bonus: SEASON_GOAL_BOOST,
		completedAt: at,
		expiresAt: at,
		status: "completed",
	});
	const endsAt = bonus?.endsAt ?? null;
	return endsAt && new Date(endsAt) > now ? endsAt : null;
}

/** The running season's goal without the viewer; null while it has none. */
async function sharedGoal(now: Date): Promise<SeasonGoalData | null> {
	const season = await seasonAtTime(now);
	const goal = season
		? await SeasonGoalModel.findOne({
				season: season.number,
			}).lean<StoredSeasonGoal>()
		: null;
	if (!(season && goal)) {
		return null;
	}
	const excluded = await seasonExcludedIds();
	const [totals, top, boostActiveUntil] = await Promise.all([
		seasonGoalTotals(season.number, excluded),
		topOf(season.number, goal.goals, excluded),
		boostUntil(goal, now),
	]);
	const reached = new Set(goal.reached.map((r) => r.percent));
	return {
		boostActiveUntil,
		milestones: SEASON_GOAL_MILESTONES.map(({ chest, percent, reward }) => ({
			kind: chest ? "crate" : "boost",
			paidToYou: false,
			percent,
			reached: reached.has(percent),
			reward,
		})),
		percent: seasonGoalPercent(totals, goal.goals),
		season: {
			endsAt: season.endsAt.toISOString(),
			name: season.name,
			number: season.number,
			startsAt: season.startsAt.toISOString(),
		},
		top,
		tracks: SEASON_GOAL_TRACKS.map(({ id, label, unit }) => ({
			current: totals[id],
			goal: goal.goals[id],
			id,
			label,
			unit,
		})),
		you: null,
	};
}

/** The season goal for this viewer (null: signed out). */
export async function seasonGoalView(
	viewerId: string | null,
	now = new Date()
): Promise<SeasonGoalData | null> {
	const shared = await cached("seasons:goal", LIVE_TTL_MS, () =>
		sharedGoal(now)
	);
	if (!(shared && viewerId)) {
		return shared;
	}
	const mine = {
		season: shared.season.number,
		userId: new mongoose.Types.ObjectId(viewerId),
	};
	const [row, paid, excluded] = await Promise.all([
		SeasonPlayerModel.findOne(mine, { stats: 1 }).lean<{
			stats?: Record<string, number>;
		}>(),
		SeasonGoalRewardModel.find(mine, { percent: 1 }).lean<
			{ percent: number }[]
		>(),
		seasonExcludedIds(),
	]);
	const stats = row?.stats ?? {};
	const hours = (stats.timePlayed ?? 0) / 3600;
	const contributed =
		SEASON_GOAL_TRACKS.some((t) => t.stats.some((s) => (stats[s] ?? 0) > 0)) &&
		!excluded.some((id) => String(id) === viewerId);
	const paidPercents = new Set(paid.map((p) => p.percent));
	return {
		...shared,
		milestones: shared.milestones.map((m) => ({
			...m,
			paidToYou: paidPercents.has(m.percent),
		})),
		you: {
			contributed,
			hours,
			qualifies: contributed && hours >= SEASON_QUALIFY_HOURS,
		},
	};
}
