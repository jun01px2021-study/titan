// Win runs (titantf/titan#213): what one finished round or mission does to the
// runs of its players, and what a run pays when it ends. The rules and rewards
// are `@hype/contracts/win-run`; which games count is in ./rounds.ts and
// ./missions.ts.
//
// Every write joins the event's (or the website action's) transaction. A game
// is in a run once, by its key, and a run is paid by the write that ends it, so
// an event or a click that comes twice changes nothing.
import {
	type WinRunEnd,
	type WinRunGame,
	type WinRunPrize,
	winRunAfter,
	winRunLine,
	winRunPrize,
} from "@hype/contracts/win-run";
import { ProfileModel, WinRunModel } from "@hype/db";

import { GameRejection } from "../core/errors";
import { playPaysNothing } from "../core/idle-server";
import type { EventCtx } from "../core/registry";
import type { Reward } from "../core/rewards";
import type { ObjectId } from "../core/types";

/** In-game notice: one line for the chat (titan-players/winrun.sp). */
const NOTICE = "winrun.result";

export interface RunRow {
	_id: ObjectId;
	active: boolean;
	end: WinRunEnd | null;
	endedAt: Date | null;
	games: { at: Date; kind: WinRunGame; map: string; won: boolean }[];
	losses: number;
	paid: WinRunPrize | null;
	startedAt: Date;
	steamId: string;
	userId: ObjectId;
	wins: number;
}

type PayCtx = Pick<EventCtx, "rewards" | "session">;
type GameCtx = Pick<
	EventCtx,
	"notice" | "occurredAt" | "rewards" | "server" | "session"
>;

/** Play counts on our own servers, but not on the idle ones. */
export const runsCount = (ctx: Pick<EventCtx, "server">): boolean =>
	ctx.server.trust === "official" && !playPaysNothing(ctx.server);

/** False when the catalogue has no such chest: the rest is still paid. */
async function giveChest(
	{ rewards }: PayCtx,
	userId: ObjectId,
	tier: string
): Promise<boolean> {
	try {
		await rewards.grant(userId, [{ kind: "chest", tier }], {
			reason: "challenges.winRun",
		});
		return true;
	} catch (error) {
		// Thrown before anything is written.
		if (error instanceof GameRejection && error.code === "REWARD_MISSING") {
			return false;
		}
		throw error;
	}
}

/** What the player got; null without a win, and for an account that is gone. */
async function pay(
	ctx: PayCtx,
	{ userId, wins }: Pick<RunRow, "userId" | "wins">
): Promise<WinRunPrize | null> {
	const prize = winRunPrize(wins);
	const known =
		prize && (await ProfileModel.exists({ userId }).session(ctx.session));
	if (!(prize && known)) {
		return null;
	}
	const rewards: Reward[] = [
		{
			baseMilliXp: prize.xp * 1000,
			exact: true,
			kind: "xp",
			reason: "challenges.winRun",
		},
	];
	if (prize.gems > 0) {
		rewards.push({ amount: prize.gems, kind: "gems" });
	}
	await ctx.rewards.grant(userId, rewards, { reason: "challenges.winRun" });
	const chest =
		prize.chest && (await giveChest(ctx, userId, prize.chest))
			? prize.chest
			: null;
	return { ...prize, chest };
}

/**
 * Ends a run and pays it. The caller read it as active in this transaction, so
 * of two that end it at once only one can commit. Null when it is over already.
 */
export async function endRun(
	ctx: PayCtx,
	run: Pick<RunRow, "_id" | "userId" | "wins">,
	end: WinRunEnd,
	at: Date
): Promise<RunRow | null> {
	const over = await WinRunModel.findOneAndUpdate(
		{ _id: run._id, active: true },
		{ $set: { active: false, end, endedAt: at } },
		{ returnDocument: "after", session: ctx.session }
	).lean<RunRow>();
	if (!over) {
		return null;
	}
	const paid = await pay(ctx, over);
	if (paid) {
		await WinRunModel.updateOne(
			{ _id: run._id },
			{ $set: { paid } },
			{ session: ctx.session }
		);
	}
	return { ...over, paid };
}

export interface RunResult {
	steamId: string;
	won: boolean;
}

export interface RunGame {
	/** The same for a game that is sent again. */
	key: string;
	kind: WinRunGame;
	map: string;
	/** A game that was going on when the run began does not count. */
	startedAt: Date;
}

/** Counts a finished game in the runs of these players; returns those it counted for. */
export async function settleGame(
	ctx: GameCtx,
	game: RunGame,
	results: readonly RunResult[]
): Promise<RunResult[]> {
	if (results.length === 0) {
		return [];
	}
	const wonBy = new Map(results.map(({ steamId, won }) => [steamId, won]));
	const runs = await WinRunModel.find(
		{
			active: true,
			"games.key": { $ne: game.key },
			startedAt: { $lte: game.startedAt },
			steamId: { $in: [...wonBy.keys()] },
		},
		null,
		{ session: ctx.session }
	).lean<RunRow[]>();
	const counted: RunResult[] = [];
	for (const run of runs) {
		const won = wonBy.get(run.steamId) ?? false;
		const { end, losses, wins } = winRunAfter(run, won);
		// biome-ignore lint/performance/noAwaitInLoops: a transaction runs one operation at a time
		const { modifiedCount } = await WinRunModel.updateOne(
			{ _id: run._id, active: true, "games.key": { $ne: game.key } },
			{
				$push: {
					games: {
						at: ctx.occurredAt,
						key: game.key,
						kind: game.kind,
						map: game.map,
						won,
					},
				},
				$set: { losses, wins },
			},
			{ session: ctx.session }
		);
		if (modifiedCount === 0) {
			continue;
		}
		const over = end
			? await endRun(ctx, { ...run, wins }, end, ctx.occurredAt)
			: null;
		ctx.notice(run.steamId, NOTICE, {
			ended: end !== null,
			text: winRunLine({ end, losses, paid: over?.paid ?? null, wins }, won),
			won,
		});
		counted.push({ steamId: run.steamId, won });
	}
	return counted;
}
