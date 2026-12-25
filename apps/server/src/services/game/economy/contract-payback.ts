// The XP of 14 won team contracts that the website refused (#1990, #1945).
// Two giants went down one second after the start and came in as too early;
// twelve wins on Machine Attacks came in without the team that won. The server
// logs say RED won all of them. Both causes are fixed, and the players that
// helped get the base XP once.
//
// The refused events are still stored, so they say who helped. A run that was
// closed in the meantime was paid the normal way and is left out.
//
// Safe to run twice: each reward leaves one XP row (CONTRACT_PAYBACK_REASON)
// with its own key, and every transaction reads that row first. Two runs at the
// same time both write the player's profile, so one of them starts over and
// then finds the row of the other. The staff log line is part of the same
// transaction. Flat XP, the usual rewards of a level reached, no message.
import {
	GameEventModel,
	GameSideQuestRunModel,
	type mongoose,
	ProfileModel,
	XpEntryModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { logStaffAction } from "../../admin/logs";
import { MILLI_XP, raiseCareerXp } from "../../core/career-xp";
import {
	SHOWN_LEVEL_FIELDS,
	type ShownLevelSource,
	shownLevel,
} from "../../core/shown-level";
import { recordXpDay } from "../../core/xp-day";
import { payLevels } from "./episode-payback";
import { type ChestIds, chestItems } from "./levelup-payback";

type ObjectId = mongoose.Types.ObjectId;

/** The XP reason of a team contract paid late. */
export const CONTRACT_PAYBACK_REASON = "mvm.contract.payback";
const REF_TYPE = "TeamContractRun";
/** Every one of these contracts was an easy one. */
export const CONTRACT_PAYBACK_XP = 500;

/** The refused wins, by the run key the game server gave them. */
export const REFUSED_RUNS: readonly string[] = [
	"tc-1798027052-693c",
	"tc-1798030749-9837",
	"tc-1798035163-c9bd",
	"tc-1798052666-6c27",
	"tc-1798055463-bea6",
	"tc-1798101627-4af4",
	"tc-1798105804-4b91",
	"tc-1798109849-8d77",
	"tc-1798110519-016c",
	"tc-1798123839-c500",
	"tc-1798126480-595d",
	"tc-1798127904-abb9",
	"tc-1798139206-5651",
	"tc-1798140479-f720",
];

interface RefusedWin {
	payload: { contributors?: string[]; runKey: string };
	serverId: ObjectId;
}

interface Player extends ShownLevelSource {
	steamId: string;
	userId?: ObjectId;
}

interface Reward {
	player: Player & { userId: ObjectId };
	runKey: string;
}

export interface ContractPaybackResult {
	/** Rewards that could not be paid (nothing of them is kept). */
	failed: number;
	/** Level-ups, each with its usual credits and chest. */
	levels: number;
	/** Rewards of players without a profile. */
	noProfile: number;
	/** Rewards a run paid before. */
	paidBefore: number;
	players: number;
	rewards: number;
	/** Wins left out: the run is closed or unknown, so it may be paid. */
	unclear: number;
	/** Refused wins found. */
	wins: number;
	xp: number;
}

const keyOf = (runKey: string, steamId: string) => `${runKey}:${steamId}`;

const refusedWins = () =>
	GameEventModel.find(
		{
			class: "value",
			code: { $in: ["EXPIRED", "INVALID_PAYLOAD"] },
			"payload.outcome": "won",
			"payload.runKey": { $in: REFUSED_RUNS },
			"payload.team": { $in: ["both", "red"] },
			status: "rejected",
			type: "teamcontracts.complete",
		},
		{ "payload.contributors": 1, "payload.runKey": 1, serverId: 1 }
	).lean<RefusedWin[]>();

/** Who still gets the XP of which run, and how many are left out. */
async function dueRewards() {
	const wins = await refusedWins();
	const open = await GameSideQuestRunModel.find(
		{ completedAt: null, runKey: { $in: REFUSED_RUNS } },
		{ runKey: 1, serverId: 1 }
	).lean<{ runKey: string; serverId: ObjectId }[]>();
	const openRuns = new Set(open.map((r) => `${r.serverId}:${r.runKey}`));
	const helpers = wins.flatMap((w) => w.payload.contributors ?? []);
	const profiles = await ProfileModel.find(
		{ steamId: { $in: [...new Set(helpers)] } },
		{ ...SHOWN_LEVEL_FIELDS, steamId: 1, userId: 1 }
	).lean<Player[]>();
	const playerOf = new Map(profiles.map((p) => [p.steamId, p]));
	const paidKeys = new Set<unknown>(
		await XpEntryModel.distinct("refId", {
			reason: CONTRACT_PAYBACK_REASON,
			userId: { $in: profiles.flatMap((p) => p.userId ?? []) },
		})
	);
	const due = new Map<string, Reward>();
	const leftOut = { noProfile: 0, paidBefore: 0, unclear: 0 };
	for (const { payload, serverId } of wins) {
		const { contributors = [], runKey } = payload;
		if (!openRuns.has(`${serverId}:${runKey}`)) {
			leftOut.unclear += 1;
			continue;
		}
		for (const steamId of new Set(contributors)) {
			const player = playerOf.get(steamId);
			if (!player?.userId) {
				leftOut.noProfile += 1;
			} else if (paidKeys.has(keyOf(runKey, steamId))) {
				leftOut.paidBefore += 1;
			} else {
				due.set(keyOf(runKey, steamId), {
					player: { ...player, userId: player.userId },
					runKey,
				});
			}
		}
	}
	return { due: [...due.values()], leftOut: { ...leftOut, wins: wins.length } };
}

/** Pay one reward; null when a run paid it before. */
const payReward = (
	{ player: { steamId, userId }, runKey }: Reward,
	chests: ChestIds
): Promise<{ levels: number } | null> =>
	withTransaction(async (session) => {
		const key = keyOf(runKey, steamId);
		const before = await XpEntryModel.exists({
			reason: CONTRACT_PAYBACK_REASON,
			refId: key,
			userId,
		}).session(session);
		if (before) {
			return null;
		}
		const profile = await ProfileModel.findOne(
			{ userId },
			{ "rebirth.count": 1 },
			{ session }
		).lean<{ rebirth?: { count?: number } }>();
		const career = await raiseCareerXp({
			late: true,
			line: {
				meta: { run: runKey },
				reason: CONTRACT_PAYBACK_REASON,
				ref: { id: key, type: REF_TYPE },
			},
			milliXp: CONTRACT_PAYBACK_XP * MILLI_XP,
			session,
			userId,
		});
		if (!career) {
			throw new Error("the profile is gone");
		}
		await recordXpDay(steamId, career.xp, "other", session);
		await payLevels(
			{ rebirths: profile?.rebirth?.count ?? 0, steamId, userId },
			{
				from: career.from,
				ref: { id: key, type: REF_TYPE },
				to: career.level,
			},
			chests,
			session
		);
		await logStaffAction(
			{ id: null, name: "Titan" },
			`added ${career.xp} XP to "${steamId}" (won team contract ${runKey} was not paid, #1990)`,
			{ session }
		);
		return { levels: career.level - career.from };
	});

/** What a run would pay. */
function planOf(due: readonly Reward[]) {
	const counts = new Map<string, { player: Player; rewards: number }>();
	for (const { player } of due) {
		const one = counts.get(player.steamId) ?? { player, rewards: 0 };
		one.rewards += 1;
		counts.set(player.steamId, one);
	}
	let levels = 0;
	for (const { player, rewards } of counts.values()) {
		const score = (player.score ?? 0) + rewards * CONTRACT_PAYBACK_XP;
		levels += shownLevel({ ...player, score }).level - shownLevel(player).level;
	}
	return {
		failed: 0,
		levels,
		players: counts.size,
		rewards: due.length,
		xp: due.length * CONTRACT_PAYBACK_XP,
	};
}

/**
 * Count (`write: false`) or pay the refused wins. A write stops before the
 * first payment when the total is above `maxXp`.
 */
export async function payRefusedContracts({
	maxXp,
	write,
}: {
	maxXp: number;
	write: boolean;
}): Promise<ContractPaybackResult> {
	const { due, leftOut } = await dueRewards();
	const plan = planOf(due);
	if (!write) {
		return { ...leftOut, ...plan };
	}
	if (plan.xp > maxXp) {
		throw new Error(
			`The total is ${plan.xp} XP, above the limit of ${maxXp} XP: nothing was paid`
		);
	}
	const chests = await chestItems();
	const players = new Set<string>();
	const total = { failed: 0, levels: 0, rewards: 0 };
	for (const reward of due) {
		try {
			// biome-ignore lint/performance/noAwaitInLoops: one small transaction at a time, a player can be in several
			const paid = await payReward(reward, chests);
			if (paid) {
				total.levels += paid.levels;
				total.rewards += 1;
				players.add(reward.player.steamId);
			}
		} catch (error) {
			total.failed += 1;
			console.error(
				`  one reward failed: ${error instanceof Error ? error.message : "unknown error"}`
			);
		}
	}
	return {
		...leftOut,
		...total,
		players: players.size,
		xp: total.rewards * CONTRACT_PAYBACK_XP,
	};
}
