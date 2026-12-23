// Time-based rewards derived from `playtime:*` seconds (ARCHITECTURE.md §6.1).
// Replaces the legacy per-client timers (`Timer_DropGems` 180 s,
// `Timer_LuckyCoin` 60 s, `Timer_XP` 85 XP / 300 s) and revision 1's
// `economy.tick`.
//
// The `playtime` counter prefix belongs to players-chat. Economy subscribes
// through its `onPlaytime` listener (see ./index.ts), which runs inside the same
// `counters.delta` transaction with the clamped seconds of the flush. All
// connected seconds (`total`, AFK seconds included, #799) earn gems, lucky
// coins and "Time Played" XP.
//
// Bounds: the seconds must fit inside the session's verified window
// (`GamePresence.startedAt` .. the event's `to`, plus one 10 s tick of slack),
// and at most 24 h of seconds earn rewards per player and wall-clock (UTC) day
// across all servers. On top, at most `LIMITS.maxTimeXpPerDay` base
// "Time Played" XP (before boosts) is granted per player and UTC day (#199);
// gems, lucky coins and every other XP reason are not limited by it
// (`accrual.timeXpToday`, same day key as `econDay`). Fractional progress
// carries over in `GamePlayerState.accrual` (gemSec, luckySec, xpSec). `afkXpSec` is the
// leftover of the old AFK share (before #799): it folds into `xpSec` once.
import { GamePlayerStateModel, GamePresenceModel } from "@hype/db";
import { LIMITS } from "@hype/game-contract";
import { logEvent } from "../../../lib/request-log";
import { isPlusActive } from "../../core/badges";
import { seedXp } from "../../servers/auto-seed/rules";
import { autoSeedXpRate } from "../../servers/auto-seed/xp";

import type { EventCtx } from "../core/registry";
import type { Reward } from "../core/rewards";
import {
	gemsPerDrop,
	luckyPerCoin,
	serverBoostState,
	TIME_RATES,
} from "./boosts";
import { localTime, utcDayKey } from "./clock";
import { ADS_FRESH_MS } from "./progress";

/** One plugin tick (playtime is added every 10 s). */
const WINDOW_SLACK_SECONDS = 10;

export interface PlaytimeRewardSummary {
	/** Extra XP of Auto seed on this flush (#1691), no boosts on top. */
	autoSeedXp: number;
	/** Seconds that earned rewards after the window and daily caps. */
	creditedSeconds: number;
	gems: number;
	luckycoins: number;
	/** Base milli-XP (before boosts) of the "Time Played" awards. */
	timeMilliXpBase: number;
	/** Base XP the daily time XP cap held back from this flush (#199). */
	timeXpCapped: number;
}

interface Accrual {
	adsSeenAt?: number;
	afkXpSec?: number;
	/** Auto seed XP granted on `econDay` (#1691). */
	autoSeedXpToday?: number;
	econDay?: string;
	econSeconds?: number;
	gemSec?: number;
	luckySec?: number;
	/** Base "Time Played" XP granted on `econDay` (#199). */
	timeXpToday?: number;
	xpSec?: number;
}

/** Base "Time Played" XP still grantable under the daily cap (never negative). */
export const timeXpAllowed = (
	earned: number,
	usedToday: number,
	cap: number = LIMITS.maxTimeXpPerDay
): number => Math.max(0, Math.min(earned, cap - usedToday));

export interface TimeXpToday {
	/** Base XP (before boosts) a player may earn from time played per UTC day. */
	cap: number;
	/** Base time XP earned so far this UTC day. */
	earned: number;
	/** Base time XP left today (0 = cap reached). */
	remaining: number;
	/** Unix seconds of the next UTC midnight, when the cap resets. */
	resetsAt: number;
}

/** Daily time XP cap state of an accrual on `now`'s UTC day. */
export function timeXpOf(acc: Accrual | undefined, now: Date): TimeXpToday {
	const cap = LIMITS.maxTimeXpPerDay;
	const earned =
		acc?.econDay === utcDayKey(now) ? Math.max(0, acc.timeXpToday ?? 0) : 0;
	const midnight = new Date(now);
	midnight.setUTCHours(24, 0, 0, 0);
	return {
		cap,
		earned,
		remaining: Math.max(0, cap - earned),
		resetsAt: Math.floor(midnight.getTime() / 1000),
	};
}

/** `timeXpOf` for a player (today feed, #199). */
export async function timeXpToday(
	steamId: string,
	now = new Date()
): Promise<TimeXpToday> {
	const state = await GamePlayerStateModel.findOne(
		{ steamId },
		{ accrual: 1 }
	).lean<{ accrual?: Accrual }>();
	return timeXpOf(state?.accrual, now);
}

async function verifiedWindowSeconds(
	ctx: EventCtx,
	window: { from: Date; to: Date }
): Promise<number> {
	if (!ctx.sessionId) {
		return 0;
	}
	const presence = await GamePresenceModel.findOne(
		{ installId: ctx.install.installId, sessionId: ctx.sessionId },
		{ startedAt: 1 },
		{ session: ctx.session }
	).lean();
	if (!presence) {
		return 0;
	}
	const start = Math.max(window.from.getTime(), presence.startedAt.getTime());
	const end = Math.min(window.to.getTime(), ctx.occurredAt.getTime());
	return Math.max(0, Math.floor((end - start) / 1000)) + WINDOW_SLACK_SECONDS;
}

function divide(total: number, every: number) {
	return { drops: Math.floor(total / every), rest: total % every };
}

/**
 * Gems of one boosted gem drop for the event's player (legacy `Client_DropGems`):
 * base + event/raid/twilight/weekend-tag/Plus bonuses, + 1 when the player
 * reported the HTML MOTD enabled (ads) in the last 10 minutes.
 */
export async function gemsOfOneDrop(
	ctx: EventCtx,
	adsSeenAt: number | undefined
): Promise<number> {
	const state = await serverBoostState(ctx.server, ctx.occurredAt);
	const plusUntil = ctx.profile?.plusUntil ?? null;
	const at = ctx.occurredAt.getTime();
	const ads = adsSeenAt !== undefined && at - adsSeenAt <= ADS_FRESH_MS ? 1 : 0;
	return (
		gemsPerDrop({
			local: localTime(ctx.occurredAt, ctx.server.region),
			name: ctx.profile?.name ?? "",
			plus: isPlusActive(plusUntil, at),
			state,
		}) + ads
	);
}

/** Seconds kept under a budget (never negative). */
export const capSeconds = (seconds: number, budget: number): number =>
	Math.max(0, Math.min(seconds, Math.floor(budget)));

/** Extra XP of Auto seed (#1691) on top of `timeXp` of Time Played XP. */
async function autoSeedXpOf(
	ctx: EventCtx,
	timeXp: number,
	usedToday: number
): Promise<number> {
	if (!(ctx.userId && timeXp > 0)) {
		return 0;
	}
	const rate = await autoSeedXpRate(ctx.userId, ctx.server._id, ctx.receivedAt);
	const xp = rate ? seedXp(timeXp, rate.percent, usedToday, rate.rules) : 0;
	if (rate && xp > 0) {
		logEvent("info", {
			action: "economy.auto_seed.xp",
			percent: rate.percent,
			server: String(ctx.server._id),
			xp,
		});
	}
	return xp;
}

/**
 * Convert the team seconds of one `playtime:*` flush of the event's player
 * into gems, lucky coins and boosted "Time Played" XP (AFK seconds count in
 * full, #799).
 * Idempotent through the event id (it runs inside the `counters.delta`
 * transaction).
 */
export async function applyPlaytimeRewards(
	ctx: EventCtx,
	input: number,
	window: { from: Date; to: Date }
): Promise<PlaytimeRewardSummary> {
	const summary: PlaytimeRewardSummary = {
		autoSeedXp: 0,
		creditedSeconds: 0,
		gems: 0,
		luckycoins: 0,
		timeMilliXpBase: 0,
		timeXpCapped: 0,
	};
	const { steamId, userId } = ctx;
	if (!(steamId && userId)) {
		return summary;
	}
	let seconds = Math.max(0, Math.floor(input));
	if (seconds <= 0) {
		return summary;
	}
	seconds = capSeconds(seconds, await verifiedWindowSeconds(ctx, window));

	const state = await GamePlayerStateModel.findOne(
		{ steamId },
		{ accrual: 1 },
		{ session: ctx.session }
	).lean<{ accrual?: Accrual }>();
	const acc = state?.accrual ?? {};
	const day = utcDayKey(ctx.receivedAt);
	const today: Accrual = acc.econDay === day ? acc : {};
	const usedToday = today.econSeconds ?? 0;
	const credited = capSeconds(
		seconds,
		LIMITS.maxPlaytimeSecondsPerDay - usedToday
	);
	if (credited <= 0) {
		return summary;
	}

	const gem = divide((acc.gemSec ?? 0) + credited, TIME_RATES.gemSeconds);
	const lucky = divide((acc.luckySec ?? 0) + credited, TIME_RATES.luckySeconds);
	const xp = divide(
		(acc.xpSec ?? 0) + (acc.afkXpSec ?? 0) + credited,
		TIME_RATES.timeXpSeconds
	);
	// Legacy `g_bIsDev()`: no XP on dev servers (gems and coins still drop).
	const earnedXp =
		ctx.server.trust === "dev" ? 0 : xp.drops * TIME_RATES.timeXpBase;
	const xpUsedToday = today.timeXpToday ?? 0;
	const grantedXp = timeXpAllowed(earnedXp, xpUsedToday);
	summary.timeXpCapped = earnedXp - grantedXp;
	const seedUsedToday = today.autoSeedXpToday ?? 0;
	summary.autoSeedXp = await autoSeedXpOf(ctx, grantedXp, seedUsedToday);

	await GamePlayerStateModel.updateOne(
		{ steamId },
		{
			$set: {
				"accrual.autoSeedXpToday": seedUsedToday + summary.autoSeedXp,
				"accrual.econDay": day,
				"accrual.econSeconds": usedToday + credited,
				"accrual.gemSec": gem.rest,
				"accrual.luckySec": lucky.rest,
				"accrual.timeXpToday": xpUsedToday + grantedXp,
				"accrual.xpSec": xp.rest,
				userId,
			},
			$setOnInsert: { steamId },
			$unset: { "accrual.afkXpSec": "" },
		},
		{ session: ctx.session, upsert: true }
	);

	const local = localTime(ctx.occurredAt, ctx.server.region);
	const rewards: Reward[] = [];
	if (gem.drops > 0) {
		summary.gems = gem.drops * (await gemsOfOneDrop(ctx, acc.adsSeenAt));
		rewards.push({ amount: summary.gems, kind: "gems" });
	}
	if (lucky.drops > 0) {
		summary.luckycoins = lucky.drops * luckyPerCoin(local);
		rewards.push({ amount: summary.luckycoins, kind: "luckycoins" });
	}
	const timeMilli = grantedXp * 1000;
	if (timeMilli > 0) {
		summary.timeMilliXpBase = timeMilli;
		rewards.push({
			baseMilliXp: timeMilli,
			kind: "xp",
			reason: "timePlayed",
		});
	}
	if (summary.autoSeedXp > 0) {
		rewards.push({
			baseMilliXp: summary.autoSeedXp * 1000,
			kind: "xp",
			reason: "autoSeed",
		});
	}
	if (rewards.length > 0) {
		await ctx.rewards.grant(userId, rewards, { reason: "playtime" });
	}
	summary.creditedSeconds = credited;
	return summary;
}
