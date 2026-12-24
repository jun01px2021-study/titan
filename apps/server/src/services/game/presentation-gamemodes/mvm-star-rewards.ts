// The rewards for the first time a player gets 2, 3, 4 and 5 stars on an MvM
// mission (#1980), each once per mission whatever the team size, and one for 5
// stars on every mission of a map. The run's end pays them; the hourly job
// `mvm-star-times` pays what is still owed: runs from before these rewards, runs
// rated later, and runs that count again. `NovusStarReward` has what was paid.
import {
	type mongoose,
	NovusMissionCompletionModel,
	NovusStarRewardModel,
	ProfileModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";
import {
	MVM_RATING,
	MVM_RECORD_REWARDS,
	type MvmRunReward,
	mvmRewardLines,
} from "@hype/game-contract";

import { notify } from "../../core/notifications";
import {
	mapKey,
	missionNamed,
	missionRecords,
	missionsOfMap,
	type SavedAs,
} from "../../stats/mission-records";
import { siteCtxIn } from "../core/site-ctx";
import type { ObjectId } from "../core/types";
import { giveChest, type PaidPlayer } from "./mvm-record-rewards";
import { shortMissions } from "./mvm-short-missions";
import { NOT_AFK } from "./mvm-times";

interface StarRun extends SavedAs {
	sessionId: ObjectId;
	stars: number | null;
}

const REWARDED = [2, 3, 4, 5] as const;
const MOST = 5;

/** The missions of a map with rewards that a player can still play: the ones on our lists. */
async function missionsToDo(map: string): Promise<string[]> {
	return missionsOfMap(await missionRecords(), map)
		.filter(({ tier, tooShort }) => tier !== "other" && !tooShort)
		.map(({ id }) => id);
}

/** Pays the stars a player gets for the first time with this run. */
async function payPlayer(
	run: StarRun & { stars: number },
	player: PaidPlayer,
	mission: { id: string; name: string },
	session: mongoose.ClientSession
): Promise<MvmRunReward[]> {
	const { steamId } = player;
	const map = mapKey(run.map);
	const had = await NovusStarRewardModel.find(
		{ map, steamId },
		{ _id: 0, mission: 1, star: 1 },
		{ session }
	).lean<{ mission: string; star: number }[]>();
	const has = (id: string, star: number) =>
		had.some((one) => one.mission === id && one.star === star);
	const row = { map, paidAt: new Date(), sessionId: run.sessionId, steamId };
	const given: MvmRunReward[] = [];
	for (const star of REWARDED) {
		const chest = MVM_RECORD_REWARDS.stars[star];
		if (
			star > run.stars ||
			has(mission.id, star) ||
			// biome-ignore lint/performance/noAwaitInLoops: grants are ordered inside one transaction
			!(await giveChest(player, chest, mission.name))
		) {
			continue;
		}
		await NovusStarRewardModel.create(
			[{ ...row, chest, mission: mission.id, star }],
			{ session }
		);
		had.push({ mission: mission.id, star });
		given.push({ chest, kind: "star", star });
	}
	if (run.stars < MOST || has("", MOST)) {
		return given;
	}
	const missions = await missionsToDo(run.map);
	const { chest, minMissions } = MVM_RECORD_REWARDS.map;
	if (
		missions.length >= minMissions &&
		missions.every((id) => has(id, MOST)) &&
		(await giveChest(player, chest, mission.name))
	) {
		await NovusStarRewardModel.create(
			[{ ...row, chest, mission: "", star: MOST }],
			{ session }
		);
		given.push({ chest, kind: "map" });
	}
	return given;
}

/** Pays the first stars of a ranked run; what each player got for them. */
export async function payStars(
	run: StarRun,
	players: readonly PaidPlayer[],
	session: mongoose.ClientSession
): Promise<Map<string, MvmRunReward[]>> {
	const out = new Map<string, MvmRunReward[]>();
	const { stars } = run;
	if (stars === null || stars < REWARDED[0] || players.length === 0) {
		return out;
	}
	const mission = await missionNamed(run);
	for (const player of players) {
		out.set(
			player.steamId,
			// biome-ignore lint/performance/noAwaitInLoops: grants are ordered inside one transaction
			await payPlayer({ ...run, stars }, player, mission, session)
		);
	}
	return out;
}

/* ------------------------------ what is owed ------------------------------ */

interface OwedRow extends SavedAs {
	_id: ObjectId;
	sessionId: ObjectId;
	stars: number;
	steamId: string;
}

/** Each player's best ranked run of each mission: the most stars, the first of them. */
const bestStars = () =>
	NovusMissionCompletionModel.aggregate<OwedRow>([
		{
			$match: {
				...NOT_AFK,
				// `bonusXp` is left out on dev servers.
				bonusXp: { $exists: true },
				sessionId: { $type: "objectId" },
				stars: { $gte: REWARDED[0] },
				unranked: "",
				$expr: {
					$gte: [
						{ $ifNull: ["$wavesPlayed", 0] },
						{
							$multiply: [
								{ $ifNull: ["$waves", Number.MAX_SAFE_INTEGER] },
								MVM_RATING.minWaveShare,
							],
						},
					],
				},
			},
		},
		{ $sort: { stars: -1, completedAt: 1 } },
		{
			$group: {
				_id: { map: "$map", popfile: "$popfile", steamId: "$steamId" },
				run: { $first: "$$ROOT" },
			},
		},
		{ $replaceRoot: { newRoot: "$run" } },
		{
			$project: {
				map: 1,
				popfile: 1,
				sessionId: 1,
				stars: 1,
				steamId: 1,
			},
		},
	]);

/** Pays one run's owed stars to its player; what they got. */
async function payOwed(row: OwedRow): Promise<MvmRunReward[]> {
	return await withTransaction(async (session) => {
		const profile = await ProfileModel.findOne(
			{ steamId: row.steamId },
			{ userId: 1 },
			{ session }
		).lean<{ userId?: ObjectId }>();
		const ctx = profile?.userId
			? await siteCtxIn(
					{
						ledgerRef: { id: row._id, type: "NovusMissionCompletion" },
						type: "site.mvm.stars",
						userId: profile.userId,
					},
					session
				)
			: null;
		if (!(ctx && profile?.userId)) {
			return [];
		}
		const player: PaidPlayer = {
			dayPaid: false,
			rewards: ctx.rewards,
			steamId: row.steamId,
			userId: profile.userId,
		};
		const paid = await payStars(row, [player], session);
		const rewards = paid.get(row.steamId) ?? [];
		if (rewards.length > 0) {
			await NovusMissionCompletionModel.updateOne(
				{ _id: row._id },
				{ $push: { rewards: { $each: rewards } } },
				{ session }
			);
			await notify(
				{
					category: "items",
					href: `/leaderboards/missions/run/${String(row.sessionId)}`,
					message: mvmRewardLines(rewards).join(". "),
					recipientId: profile.userId,
					title: `Stars on ${(await missionNamed(row)).name}`,
					type: "mvm.stars",
				},
				session
			);
		}
		return rewards;
	});
}

/** Pays the stars nobody was rewarded for yet; none of a mission that is too short (#1993). */
export async function payOwedStars(): Promise<{ starRewards: number }> {
	const rows = await bestStars();
	const paid = await NovusStarRewardModel.aggregate<{
		_id: { mission: string; steamId: string };
		star: number;
	}>([
		{ $match: { mission: { $ne: "" } } },
		{
			$group: {
				_id: { mission: "$mission", steamId: "$steamId" },
				star: { $max: "$star" },
			},
		},
	]);
	const most = new Map(
		paid.map(({ _id, star }) => [`${_id.steamId}:${_id.mission}`, star])
	);
	const short = await shortMissions();
	let starRewards = 0;
	for (const row of rows) {
		// biome-ignore lint/performance/noAwaitInLoops: one run after the other, off the request path
		const { id } = await missionNamed(row);
		if (!short.has(id) && (most.get(`${row.steamId}:${id}`) ?? 0) < row.stars) {
			starRewards += (await payOwed(row)).length;
		}
	}
	return { starRewards };
}
