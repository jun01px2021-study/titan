// Side quests (#865, #670): the server-scoped `sidequests.start` (records the
// running quest for the website's contracts page) and `sidequests.complete`
// (closes it and, when won, pays every contributor through the reward
// kernel). The plugin (titan-missions/sidequest-*.sp) runs the quest; a
// failed quest only costs the reward.
import { GameSideQuestRunModel, ProfileModel } from "@hype/db";
import {
	SIDEQUESTS,
	type SideQuestCompletePayload,
	type SideQuestStartPayload,
} from "@hype/game-contract";

import type { EventCtx } from "../core/registry";
import type { ObjectId } from "../core/types";

const MS = 1000;
const HOUR_MS = 3_600_000;
/** Clock slack between the plugin's start and the event (seconds). */
const START_SLACK_SECONDS = 60;

/** `sidequests.start`: record the run (a repeated `runKey` changes nothing). */
export async function startSideQuest(ctx: EventCtx, p: SideQuestStartPayload) {
	const { session, server } = ctx;
	if (p.endsAt <= p.startedAt) {
		ctx.reject("INVALID_PAYLOAD", "Side quest ends before it starts");
	}
	if (p.endsAt - p.startedAt > SIDEQUESTS.maxSeconds) {
		ctx.reject("INVALID_PAYLOAD", "Side quest clock longer than allowed");
	}
	const run = await GameSideQuestRunModel.findOneAndUpdate(
		{ runKey: p.runKey, serverId: server._id },
		{
			$setOnInsert: {
				endsAt: new Date(p.endsAt * MS),
				goal: p.goal,
				kind: p.kind,
				startEventId: ctx.gameEventId,
				startedAt: new Date(p.startedAt * MS),
				team: p.team,
			},
		},
		{ returnDocument: "after", session, upsert: true }
	).lean<{ _id: ObjectId }>();
	return { runId: String(run?._id) };
}

/** A won run must have lasted `minSeconds` to `maxSeconds` (plus clock slack). */
function checkWonBounds(ctx: EventCtx, p: SideQuestCompletePayload) {
	const occurred = Math.floor(ctx.occurredAt.getTime() / MS);
	if (p.startedAt > occurred + START_SLACK_SECONDS) {
		ctx.reject("INVALID_PAYLOAD", "Side quest starts after its end");
	}
	const seconds = occurred - p.startedAt;
	if (
		seconds < SIDEQUESTS.minSeconds ||
		seconds > SIDEQUESTS.maxSeconds + START_SLACK_SECONDS
	) {
		ctx.reject("EXPIRED", "Side quest run outside its time bounds");
	}
}

interface PaidRow {
	_id: string;
	n: number;
}

/** Won side quests each of `steamIds` was paid for in the last hour. */
async function paidLastHour(ctx: EventCtx, steamIds: string[]) {
	const since = new Date(ctx.occurredAt.getTime() - HOUR_MS);
	const rows = await GameSideQuestRunModel.aggregate<PaidRow>([
		{ $match: { completedAt: { $gte: since }, paid: { $in: steamIds } } },
		{ $unwind: "$paid" },
		{ $match: { paid: { $in: steamIds } } },
		{ $group: { _id: "$paid", n: { $sum: 1 } } },
	]).session(ctx.session);
	return new Map(rows.map((r) => [r._id, r.n]));
}

/** Pay `xp` base XP to every contributor with a profile, under the hourly cap. */
async function payContributors(
	ctx: EventCtx,
	contributors: string[],
	xp: number
) {
	const rewards: { steamId: string; xp: number }[] = [];
	const counts = await paidLastHour(ctx, contributors);
	const profiles = await ProfileModel.find(
		{ steamId: { $in: contributors } },
		{ steamId: 1, userId: 1 },
		{ session: ctx.session }
	).lean<{ steamId: string; userId: ObjectId }[]>();
	const byId = new Map(profiles.map((pr) => [pr.steamId, pr]));
	for (const steamId of contributors) {
		const userId = byId.get(steamId)?.userId;
		const capped = (counts.get(steamId) ?? 0) >= SIDEQUESTS.perPlayerPerHour;
		if (!userId || capped) {
			continue;
		}
		// biome-ignore lint/performance/noAwaitInLoops: grants run in order in one transaction
		const summary = await ctx.rewards.grant(
			userId,
			[{ baseMilliXp: xp * MS, kind: "xp", reason: "sideQuest" }],
			{ reason: "sidequests.complete" }
		);
		rewards.push({ steamId, xp: summary.xp });
		ctx.notice(steamId, "sidequests.rewarded", { steamId, xp: summary.xp });
	}
	return rewards;
}

/** `sidequests.complete`: close the run, pay the contributors of a win. */
export async function completeSideQuest(
	ctx: EventCtx,
	p: SideQuestCompletePayload
) {
	const { session, server } = ctx;
	const existing = await GameSideQuestRunModel.findOne(
		{ runKey: p.runKey, serverId: server._id },
		{ completedAt: 1 },
		{ session }
	).lean<{ _id: ObjectId; completedAt?: Date | null }>();
	if (existing?.completedAt) {
		ctx.reject("DUPLICATE", "This side quest already ended");
	}
	const won = p.outcome === "won";
	if (won) {
		checkWonBounds(ctx, p);
	}
	const xp = won ? Math.min(Math.max(0, p.xp), SIDEQUESTS.maxXp) : 0;
	const rewards = xp > 0 ? await payContributors(ctx, p.contributors, xp) : [];
	const occurred = Math.floor(ctx.occurredAt.getTime() / MS);
	const run = await GameSideQuestRunModel.findOneAndUpdate(
		{ runKey: p.runKey, serverId: server._id },
		{
			$set: {
				completeEventId: ctx.gameEventId,
				completedAt: ctx.occurredAt,
				contributors: p.contributors,
				outcome: p.outcome,
				paid: rewards.map((r) => r.steamId),
				// A race starts as "both" and ends with its winner (#941).
				team: p.team,
				xp,
			},
			$setOnInsert: {
				endsAt: ctx.occurredAt,
				goal: "",
				kind: p.kind,
				startedAt: new Date(Math.min(p.startedAt, occurred) * MS),
			},
		},
		{ returnDocument: "after", session, upsert: true }
	).lean<{ _id: ObjectId }>();
	return { rewards, runId: String(run?._id) };
}
