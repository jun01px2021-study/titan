// The weekly item drops (#157): a player who plays gets a number of item drops
// a week (7 unless staff set another) for sure. Whoever is behind an even pace
// over their active play time gets something from the next 20-minute play timer
// that rolled nothing. It only ever adds: every normal roll comes first, and
// more than the goal can drop by chance.
//
// Active play time is what the playtime reports count (`GamePlaytimeDay`): on a
// team, not AFK, on our own servers. The hourly cap and the server's budgets
// come first: both stop the whole loot event, and the count with it.
//
// The count is written in the transaction of the loot event, on one row per
// player. Of two servers that give at the same moment one runs its event again
// (write conflict), and then sees the other's drop.
import { DAY_MS, utcDay, utcWeek, utcWeekStart } from "@hype/contracts/utc-day";
import {
	WEEKLY_DROPS_DEFAULT,
	weeklyDropsDue,
} from "@hype/contracts/weekly-drops";
import {
	GameEventModel,
	GamePlayerStateModel,
	GamePlaytimeDayModel,
	type mongoose,
	SERVERS_CONFIG_KEY,
	ServersConfigModel,
} from "@hype/db";
import { randomInt } from "@hype/db/lib/fair";
import { economyLoot } from "@hype/game-contract";

import { notify } from "../../core/notifications";
import type { EventCtx } from "../core/registry";
import type { ObjectId } from "../core/types";
import { TIMER_ODDS, type TimerRoll } from "./loot-rolls";

type Session = mongoose.ClientSession | undefined;

/** `GamePlayerState.accrual.weeklyDrops`; `week` is the Monday it starts on. */
interface WeekCount {
	count: number;
	week: string;
}

/** The setting: sure drops a week, 0 = off. */
async function weeklyDropsGoal(session?: Session): Promise<number> {
	const doc = await ServersConfigModel.findOne(
		{ key: SERVERS_CONFIG_KEY },
		{ weeklyDrops: 1 },
		{ session }
	).lean();
	return doc?.weeklyDrops ?? WEEKLY_DROPS_DEFAULT;
}

/**
 * Item drops of the week of `now` from the loot events themselves, for a player
 * without a count: a new one, or anybody in the week this came to the site.
 */
async function countedFromEvents(
	steamId: string,
	now: Date,
	session: Session
): Promise<number> {
	const [row] = await GameEventModel.aggregate<{ count: number }>([
		{
			$match: {
				receivedAt: { $gte: utcWeekStart(now) },
				"result.granted.items.0": { $exists: true },
				"result.kind": "item",
				status: "applied",
				steamId,
				type: economyLoot.type,
			},
		},
		{
			$group: {
				_id: null,
				count: { $sum: { $size: "$result.granted.items" } },
			},
		},
	]).session(session ?? null);
	return row?.count ?? 0;
}

/**
 * Item drops the player had in the week of `now`; null when their count is of a
 * later week already (an event that came late), which it must not change.
 */
async function dropsThisWeek(
	steamId: string,
	now: Date,
	session: Session
): Promise<number | null> {
	const state = await GamePlayerStateModel.findOne(
		{ steamId },
		{ "accrual.weeklyDrops": 1 },
		{ session }
	).lean<{ accrual?: { weeklyDrops?: WeekCount } }>();
	const stored = state?.accrual?.weeklyDrops;
	if (!stored) {
		return await countedFromEvents(steamId, now, session);
	}
	const week = utcWeek(now);
	if (stored.week > week) {
		return null;
	}
	return stored.week === week ? stored.count : 0;
}

/** Seconds of active play in the week of `now`. */
async function activeSeconds(
	steamId: string,
	now: Date,
	session: Session
): Promise<number> {
	const start = utcWeekStart(now);
	const days = await GamePlaytimeDayModel.find(
		{
			day: {
				$gte: utcDay(start),
				$lt: utcDay(new Date(start.getTime() + 7 * DAY_MS)),
			},
			steamId,
		},
		{ active: 1 },
		{ session }
	).lean();
	return days.reduce((sum, { active }) => sum + (active ?? 0), 0);
}

/** Is the player behind, so that the play timer has to give them something? */
export async function weeklyDropIsDue(ctx: EventCtx): Promise<boolean> {
	const { receivedAt, session, steamId } = ctx;
	// Drops for sure are for play our own servers report.
	if (!steamId || ctx.server.trust !== "official") {
		return false;
	}
	const goal = await weeklyDropsGoal(session);
	if (goal === 0) {
		return false;
	}
	const due = weeklyDropsDue(
		await activeSeconds(steamId, receivedAt, session),
		goal
	);
	if (due === 0) {
		return false;
	}
	const count = await dropsThisWeek(steamId, receivedAt, session);
	return count !== null && count < due;
}

/**
 * What a sure drop is: an item or a trading card, as often as the timer gives
 * either on that day. `roll(min, max)` draws from [min, max).
 */
export function sureTimerRoll(
	weekend: boolean,
	roll = randomInt
): Exclude<TimerRoll, null> {
	const day = weekend ? "weekend" : "weekday";
	// 1/item, against 1/card of the rolls that gave no item.
	const items = TIMER_ODDS.card[day];
	const cards = TIMER_ODDS.item[day] - 1;
	return roll(0, items + cards) < items ? "item" : "card";
}

/**
 * Note the item drops an event gave, and tell the player once a week that they
 * have them all. It counts while the setting is off too, so that switching it
 * on in the middle of a week finds the right number.
 */
export async function countWeeklyDrops(
	ctx: EventCtx,
	given: number
): Promise<void> {
	const { receivedAt, session, steamId } = ctx;
	if (!steamId || given <= 0) {
		return;
	}
	const before = await dropsThisWeek(steamId, receivedAt, session);
	if (before === null) {
		return;
	}
	const weeklyDrops: WeekCount = {
		count: before + given,
		week: utcWeek(receivedAt),
	};
	await GamePlayerStateModel.updateOne(
		{ steamId },
		{
			$set: { "accrual.weeklyDrops": weeklyDrops },
			$setOnInsert: { steamId },
		},
		{ session, upsert: true }
	);
	const goal = await weeklyDropsGoal(session);
	if (goal === 0 || before >= goal || weeklyDrops.count < goal) {
		return;
	}
	await notify(
		{
			category: "activity",
			href: "/drops",
			message: `You have all ${goal} weekly item drops. You can still find more by chance. The next ${goal} start on Monday at 00:00 UTC.`,
			push: false,
			recipientId: ctx.userId as ObjectId,
			title: "All weekly drops found",
			type: "drops.weekly",
		},
		session
	);
}

/** The player's own count for the site; a goal of 0 = nothing to show. */
export async function weeklyDropsOf(
	steamId: string | null | undefined,
	now = new Date()
): Promise<{ count: number; goal: number }> {
	const goal = steamId ? await weeklyDropsGoal() : 0;
	if (!(steamId && goal > 0)) {
		return { count: 0, goal: 0 };
	}
	return { count: (await dropsThisWeek(steamId, now, undefined)) ?? 0, goal };
}
