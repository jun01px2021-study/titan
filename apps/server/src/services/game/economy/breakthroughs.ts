// `economy.breakthrough` (#150): XP for a streak in one life or one session on
// a server. The plugin counts the streak and says which one was reached; the
// numbers (BREAKTHROUGHS in @hype/game-contract), the daily limits and the XP
// are decided here, in the event transaction. An event is applied once, so a
// repeated delivery never pays twice.
import { GameEventModel, GamePresenceModel } from "@hype/db";
import {
	BREAKTHROUGHS,
	type BreakthroughNotice,
	type BreakthroughPayload,
	type BreakthroughResult,
	ECONOMY_BREAKTHROUGH_NOTICE,
	economyBreakthrough,
} from "@hype/game-contract";

import type { EventCtx } from "../core/registry";

/** The game counts from the join, the session may be stored a moment later. */
const SESSION_SLACK_SECONDS = 60;

/** 00:00 UTC of the day the event was received: the daily limits start again. */
function startOfUtcDay(at: Date): Date {
	const day = new Date(at);
	day.setUTCHours(0, 0, 0, 0);
	return day;
}

/** Applied breakthroughs of this kind since then, this event included. */
function countPaid(
	ctx: EventCtx,
	id: BreakthroughPayload["id"],
	since: Date,
	sessionId?: string
): Promise<number> {
	const filter: Record<string, unknown> = {
		"payload.id": id,
		receivedAt: { $gte: since },
		status: "applied",
		steamId: ctx.steamId,
		type: economyBreakthrough.type,
	};
	if (sessionId) {
		filter.sessionId = sessionId;
	}
	return GameEventModel.countDocuments(filter, { session: ctx.session });
}

/** Time on the server: the session must be that long, and it pays once. */
async function checkSession(
	ctx: EventCtx,
	id: BreakthroughPayload["id"],
	seconds: number
): Promise<void> {
	const presence = ctx.sessionId
		? await GamePresenceModel.findOne(
				{ installId: ctx.install.installId, sessionId: ctx.sessionId },
				{ startedAt: 1 },
				{ session: ctx.session }
			).lean()
		: null;
	if (!(ctx.sessionId && presence)) {
		return ctx.reject("SESSION_TOO_SHORT", "No session on this server");
	}
	const played =
		(ctx.occurredAt.getTime() - presence.startedAt.getTime()) / 1000;
	if (played + SESSION_SLACK_SECONDS < seconds) {
		return ctx.reject("SESSION_TOO_SHORT", `Needs ${seconds} s on the server`);
	}
	const paid = await countPaid(ctx, id, presence.startedAt, ctx.sessionId);
	if (paid > 1) {
		return ctx.reject("BREAKTHROUGH_DONE", "Once per session");
	}
}

export async function applyBreakthrough(
	ctx: EventCtx,
	{ id }: BreakthroughPayload
): Promise<BreakthroughResult> {
	const { steamId, userId } = ctx;
	if (!(steamId && userId)) {
		return ctx.reject("PROFILE_NOT_FOUND", "No acting player");
	}
	if (ctx.server.trust === "dev") {
		return ctx.reject("NO_REWARDS_HERE", "Dev servers pay no XP");
	}
	const breakthrough = BREAKTHROUGHS.find((known) => known.id === id);
	if (!breakthrough) {
		return ctx.reject("UNKNOWN_BREAKTHROUGH", id);
	}
	if (id === "lastSurvivor") {
		await checkSession(
			ctx,
			id,
			Math.min(breakthrough.goal, breakthrough.mvmGoal)
		);
	}
	const paid = await countPaid(ctx, id, startOfUtcDay(ctx.receivedAt));
	if (paid > breakthrough.perDay) {
		return ctx.reject(
			"BREAKTHROUGH_CAP",
			`At most ${breakthrough.perDay} ${id} a day`
		);
	}
	const { xp } = await ctx.rewards.grant(
		userId,
		[
			{
				baseMilliXp: breakthrough.xp * 1000,
				kind: "xp",
				reason: "breakthrough",
			},
		],
		{ reason: "breakthrough" }
	);
	const notice: BreakthroughNotice = { id, name: breakthrough.name, xp };
	ctx.notice(steamId, ECONOMY_BREAKTHROUGH_NOTICE, notice);
	return { id, xp };
}
