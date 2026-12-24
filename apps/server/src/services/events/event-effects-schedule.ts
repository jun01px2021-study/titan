// The timed event effects of each game server (#381, #391, #392, #338): the
// `eventEffects` section of its bootstrap. An approved event with an effect tag
// (@hype/contracts/event-effects, staff only) switches the effect on from the
// event's start to its end, on the event's server, or on every Titan server
// when it names none. The server is told 7 days ahead, so an effect starts and
// ends on time without a poll in between, and `!events` can list it.
//
// The weekend's item boxes come the same way: no event, but the same kind of
// entry for Saturday and Sunday in the server's own time zone.
import {
	EVENT_EFFECT_TAG_RE,
	type EventEffectKind,
	eventEffects,
} from "@hype/contracts/event-effects";
import { EventModel, GameServerModel } from "@hype/db";
import { EVENT_EFFECTS_MAX, type EventEffectGame } from "@hype/game-contract";

import { logGameError } from "../game/core/log";
import type { GameServerCtx } from "../game/core/types";
import { isWeekend, localTime } from "../game/economy/clock";
import { raidServerOf } from "../legends/raid-schedule";
import { VISIBLE } from "./access";
import { DAY_MS, effectiveEnd } from "./schedule";

/** Effects this far ahead are told to the servers. */
const AHEAD_MS = 7 * DAY_MS;
/** Every server asks each few minutes: the shared part is read at most this often. */
const CACHE_MS = 30_000;
const HOUR_MS = 3_600_000;
/** The weekend is told this long before it starts. */
const WEEKEND_AHEAD_HOURS = 24;
const TITLE_MAX = 80;
/** Item boxes at the weekend, in percent of a weekday's: 1 in 20 against 1 in 30. */
const WEEKEND_ITEM_BOXES = 150;

export interface EffectEventRow {
	_id: unknown;
	endAt?: Date | null;
	serverIp?: string | null;
	startAt: Date;
	tags?: string[] | null;
	title: string;
}

/** An effect with its event and the address of its server, or "" for every Titan server. */
export interface ScheduledEffect extends EventEffectGame {
	address: string;
	eventId: string;
}

const unix = (d: Date) => Math.floor(d.getTime() / 1000);

/** The effects of `events` that have not ended, soonest first. */
export function scheduledEffects(
	events: readonly EffectEventRow[],
	addresses: readonly string[],
	now: Date
): ScheduledEffect[] {
	const servers = addresses.map((address) => ({ address, name: "" }));
	return events
		.filter((e) => Boolean(e.endAt))
		.filter((e) => effectiveEnd(e).getTime() > now.getTime())
		.flatMap((e): ScheduledEffect[] => {
			const serverIp = e.serverIp ?? "";
			const everywhere = serverIp.trim() === "";
			const server = raidServerOf(serverIp, servers);
			if (!(everywhere || server)) {
				return [];
			}
			return eventEffects(e.tags ?? []).map((effect) => ({
				address: server?.address ?? "",
				endsAt: unix(effectiveEnd(e)),
				eventId: String(e._id),
				kind: effect.kind,
				percent: effect.multiplier * 100,
				startsAt: unix(e.startAt),
				title: e.title.slice(0, TITLE_MAX),
			}));
		})
		.sort((a, b) => a.startsAt - b.startsAt || a.kind.localeCompare(b.kind));
}

/**
 * The weekend's item boxes at `now` in `region`: running, or starting within a
 * day. Its edges are found hour by hour, so a clock change in it is right too.
 */
export function weekendItemBoxes(
	now: Date,
	region: string
): EventEffectGame | null {
	const weekend = (hour: number) =>
		isWeekend(localTime(new Date(hour * HOUR_MS), region));
	const current = Math.floor(now.getTime() / HOUR_MS);
	let start = current;
	if (weekend(current)) {
		while (weekend(start - 1)) {
			start -= 1;
		}
	} else {
		while (!weekend(start)) {
			start += 1;
			if (start - current > WEEKEND_AHEAD_HOURS) {
				return null;
			}
		}
	}
	let end = start;
	while (weekend(end)) {
		end += 1;
	}
	return {
		endsAt: end * (HOUR_MS / 1000),
		kind: "itemBoxes",
		percent: WEEKEND_ITEM_BOXES,
		startsAt: start * (HOUR_MS / 1000),
		title: "Boosted Drops",
	};
}

/** "Every Titan server" leaves out the ones of the community. */
const runsOn = (
	effect: ScheduledEffect,
	server: Pick<GameServerCtx, "address" | "trust">
) =>
	effect.address === server.address ||
	(effect.address === "" && server.trust !== "community");

/** The effects of `kind` that run on `server` at `at`, one per event. */
export function runningEffects(
	effects: readonly ScheduledEffect[],
	kind: EventEffectKind,
	server: Pick<GameServerCtx, "address" | "trust">,
	at: Date
): ScheduledEffect[] {
	const now = unix(at);
	return effects.filter(
		(e) =>
			e.kind === kind &&
			e.startsAt <= now &&
			now < e.endsAt &&
			runsOn(e, server)
	);
}

/**
 * The section of one server: its own and everywhere's, soonest first. A long
 * list loses its last events, never the weekend.
 */
export function effectsForServer(
	effects: readonly ScheduledEffect[],
	server: Pick<GameServerCtx, "address" | "region" | "trust">,
	now: Date
): EventEffectGame[] {
	const weekend = weekendItemBoxes(now, server.region);
	const own = effects
		.filter((e) => e.endsAt > unix(now) && runsOn(e, server))
		.slice(0, EVENT_EFFECTS_MAX - (weekend ? 1 : 0))
		.map(({ address: _, eventId: __, ...effect }) => effect);
	return [...own, ...(weekend ? [weekend] : [])].sort(
		(a, b) => a.startsAt - b.startsAt
	);
}

/** One read after the other: a game event may ask inside its transaction. */
async function loadEffects(now: Date): Promise<ScheduledEffect[]> {
	const events = await EventModel.find(
		{
			...VISIBLE,
			// An all-day event (endAt == startAt) runs 24 h from its start.
			$or: [
				{ endAt: { $gt: now } },
				{ startAt: { $gt: new Date(now.getTime() - DAY_MS) } },
			],
			startAt: { $lte: new Date(now.getTime() + AHEAD_MS) },
			tags: { $regex: EVENT_EFFECT_TAG_RE },
		},
		{ endAt: 1, serverIp: 1, startAt: 1, tags: 1, title: 1 }
	)
		.sort({ startAt: 1, _id: 1 })
		.limit(100)
		.lean<EffectEventRow[]>();
	if (events.length === 0) {
		return [];
	}
	const registry = await GameServerModel.find({}, { address: 1 }).lean<
		{ address: string }[]
	>();
	return scheduledEffects(
		events,
		registry.map((s) => s.address),
		now
	);
}

let cache: { at: number; effects: ScheduledEffect[] } | null = null;

/**
 * Every server's timed effects, at most CACHE_MS old. A failed read is logged
 * and keeps the last ones it knows (none after a restart); the next call tries
 * again.
 */
export async function currentEffects(
	now: Date = new Date()
): Promise<readonly ScheduledEffect[]> {
	if (!cache || now.getTime() - cache.at > CACHE_MS) {
		try {
			cache = { at: now.getTime(), effects: await loadEffects(now) };
		} catch (error) {
			logGameError("[events] effect schedule read failed", error);
		}
	}
	return cache?.effects ?? [];
}

/** Drops the cache. For tests, which add events and ask at once. */
export function forgetEffects(): void {
	cache = null;
}

/** The timed effects of `server`: its events' and the weekend's. */
export async function eventEffectsFor(
	server: GameServerCtx,
	now: Date = new Date()
): Promise<EventEffectGame[]> {
	return effectsForServer(await currentEffects(now), server, now);
}
