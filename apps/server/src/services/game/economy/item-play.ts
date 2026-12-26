// Items that gain levels while they are equipped (#300): a second on a team is
// 1 XP and a player kill 30 (@hype/contracts/item-xp-rules) for every item in
// the active loadout, as the class they play. It is counted from what the game
// servers send anyway, inside the event's own transaction: the playtime reports
// and the `xp:kill` counters, whose rate the foundation has already capped.
//
// Cheap for every player: a report adds to one number (`accrual.itemXp`), and
// only every five minutes of play that number is spent on the worn copies,
// which are read then and written in one write.
//
// No XP while AFK or watching, for a kill on or by an AFK player, on idle
// servers and on servers that are not our own. Never twice for the same
// second: a report sent again is not run again, and `accrual.itemUntil` is how
// far a player's time has been counted, so two sessions share the clock.
import {
	ITEM_XP_PER_KILL,
	ITEM_XP_PER_SECOND,
} from "@hype/contracts/item-xp-rules";
import { WEAPON_CLASSES } from "@hype/contracts/weapon-classes";
import { GamePlayerStateModel } from "@hype/db";
import { ECONOMY_XP_BASE } from "@hype/game-contract";

import { giveWornItemXp } from "../../inventory/item-xp";
import { activeSecondsOf } from "../../welcome-boost/start";
import { playPaysNothing } from "../core/idle-server";
import type { CounterEntryInput, EventCtx } from "../core/registry";
import type { ObjectId } from "../core/types";
import { activePreset } from "../items/common";
import type { PlaytimeSeconds } from "../players-chat/playtime";

/** The worn items get their XP each time this much is waiting: 5 minutes. */
export const ITEM_XP_BATCH = 300;

const MILLI_XP_PER_KILL = ECONOMY_XP_BASE.kill * 1000;

/** Whether play on this server levels items at all. */
const counts = (ctx: EventCtx): boolean =>
	ctx.server.trust === "official" && !playPaysNothing(ctx.server);

/** Kills of players in one batch of `xp:*` counters, both sides not AFK. */
const killsIn = (entries: readonly CounterEntryInput[]): number =>
	Math.floor(
		entries
			.filter(({ parts }) => parts.length === 1 && parts[0] === "kill")
			.reduce((sum, { delta }) => sum + Math.max(0, delta), 0) /
			MILLI_XP_PER_KILL
	);

/** Put the item XP of these kills with what the player's play time earned. */
export async function countItemKills(
	ctx: EventCtx,
	entries: readonly CounterEntryInput[]
): Promise<void> {
	const { steamId, userId } = ctx;
	const kills = killsIn(entries);
	if (!(steamId && userId && kills > 0 && counts(ctx))) {
		return;
	}
	await GamePlayerStateModel.updateOne(
		{ steamId },
		{
			$inc: { "accrual.itemXp": kills * ITEM_XP_PER_KILL },
			$set: { userId },
			$setOnInsert: { steamId },
		},
		{ session: ctx.session, upsert: true }
	);
}

/** Count the seconds of one report; returns the XP that waits for the items. */
async function addSeconds(
	ctx: EventCtx,
	{ steamId, userId }: { steamId: string; userId: ObjectId },
	active: number,
	window: { from: Date; to: Date }
): Promise<number> {
	const to = Math.min(window.to.getTime(), ctx.occurredAt.getTime());
	const from = window.from.getTime();
	const until = { $ifNull: ["$accrual.itemUntil", 0] };
	const uncounted = {
		$round: [{ $divide: [{ $subtract: [to, { $max: [from, until] }] }, 1000] }],
	};
	const seconds = { $max: [0, { $min: [active, uncounted] }] };
	const state = await GamePlayerStateModel.findOneAndUpdate(
		{ steamId },
		[
			{
				$set: {
					"accrual.itemUntil": { $max: [until, to] },
					"accrual.itemXp": {
						$add: [
							{ $ifNull: ["$accrual.itemXp", 0] },
							{ $multiply: [seconds, ITEM_XP_PER_SECOND] },
						],
					},
				},
			},
		],
		{
			projection: { "accrual.itemXp": 1 },
			returnDocument: "after",
			session: ctx.session,
			updatePipeline: true,
		}
	).lean<{ accrual?: { itemXp?: number } } | null>();
	if (state) {
		return state.accrual?.itemXp ?? 0;
	}
	// Their first report ever: no row to add to yet.
	const first =
		Math.max(0, Math.min(active, Math.round((to - from) / 1000))) *
		ITEM_XP_PER_SECOND;
	await GamePlayerStateModel.updateOne(
		{ steamId },
		{
			$set: {
				"accrual.itemUntil": to,
				"accrual.itemXp": first,
				userId,
			},
			$setOnInsert: { steamId },
		},
		{ session: ctx.session, upsert: true }
	);
	return first;
}

/** The TFClassType number of a class name, or null when it is not known. */
const classTypeOf = (name: string | null | undefined): number | null =>
	WEAPON_CLASSES.find(({ id }) => id === name)?.classType ?? null;

/** Playtime listener: the XP of the items the player wears. */
export async function countItemPlay(
	ctx: EventCtx,
	played: PlaytimeSeconds & { window: { from: Date; to: Date } }
): Promise<void> {
	const { afk, className, team, window } = played;
	const { steamId, userId } = ctx;
	const active = activeSecondsOf({ ...team, afk });
	if (!(steamId && userId && active > 0 && counts(ctx))) {
		return;
	}
	const waiting = await addSeconds(ctx, { steamId, userId }, active, window);
	if (waiting < ITEM_XP_BATCH) {
		return;
	}
	// Spent even when nothing is worn: XP is not saved up for a later item.
	await GamePlayerStateModel.updateOne(
		{ steamId },
		{ $set: { "accrual.itemXp": 0 } },
		{ session: ctx.session }
	);
	const levelUps = await giveWornItemXp(
		{
			classType: classTypeOf(className),
			// A preset tied to this server (#169) is the one they wear here.
			preset: activePreset(ctx.profile, ctx.server),
			userId,
		},
		waiting,
		ctx.session
	);
	if (levelUps.length > 0) {
		ctx.audit({ itemLevelUps: levelUps });
	}
}
