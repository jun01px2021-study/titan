// A Hunt Card stays with somebody who plays (#2027). Once a minute this looks
// at every found card of the running hunt: who holds it, and whether they
// played since the last look. A holder who stopped playing gets a notice, and
// days later the card goes back into play (./take-back.ts). Time our servers
// were all away does not count, and when play time can't be read nothing
// happens. After the hunt nobody loses a card any more.
import { HUNT_KEEP_MINUTES } from "@hype/contracts/hunt-limits";
import {
	GamePlaytimeDayModel,
	HuntCardModel,
	HuntModel,
	type mongoose,
	ProfileModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { bannedAmong } from "../core/bans";
import { DAY_MS, daysBefore, utcDay } from "../game/players-chat/util";
import { type CardCopy, findCopy } from "./copy";
import {
	cardsOf,
	type HuntCardDoc,
	type HuntDoc,
	type HuntWatch,
	type Id,
	MINUTE_MS,
	runningHunt,
} from "./hunts";
import { liveServers } from "./servers";
import { type HuntSettingsDoc, huntSettings } from "./settings";
import { tellHolder, warnNote } from "./tell";

type Session = mongoose.ClientSession;

/** Looks further apart than this mean that this server was away. */
const GAP_MS = 5 * MINUTE_MS;
/** Another run looked this short ago: it did the work of this minute. */
const JUST_NOW_MS = 30_000;
const HOUR_MS = 60 * MINUTE_MS;
/** A holder has at least this long after the notice. */
const NOTICE_MS = DAY_MS;

export const KEEP_SECONDS = HUNT_KEEP_MINUTES * 60;

/* -------------------------------- play time ------------------------------- */

type Mark = Pick<HuntWatch, "active" | "day">;

interface Played {
	/** Where to count from after this. */
	mark: Mark;
	seconds: number;
}

/**
 * Seconds of real play since `mark`: on a team, not AFK, on our own servers.
 * Null when the row that was counted from is gone, so nothing can be said.
 */
export async function playedSince(
	steamId: string,
	mark: Mark,
	now: Date,
	session?: Session
): Promise<Played | null> {
	const rows = await GamePlaytimeDayModel.find(
		{ day: { $gte: mark.day }, steamId },
		{ active: 1, day: 1 },
		{ session }
	).lean<{ active?: number; day: string }[]>();
	const on = (day: string) => rows.find((row) => row.day === day)?.active ?? 0;
	if (on(mark.day) < mark.active) {
		return null;
	}
	const total = rows.reduce((sum, row) => sum + (row.active ?? 0), 0);
	const today = utcDay(now);
	return {
		mark: { active: on(today), day: today },
		seconds: total - mark.active,
	};
}

/** Does play time come in at all? Without any, nobody can have played. */
export async function playIsCounted(
	now: Date,
	session?: Session
): Promise<boolean> {
	const row = await GamePlaytimeDayModel.findOne(
		{ active: { $gt: 0 }, day: { $gte: daysBefore(now, 1) } },
		{ _id: 1 },
		{ session }
	).lean();
	return row !== null;
}

/* ---------------------------------- dates --------------------------------- */

const downOf = (hunt: HuntDoc): number => hunt.downMs ?? 0;

const warnsAt = (
	hunt: HuntDoc,
	watch: HuntWatch,
	settings: HuntSettingsDoc
): number =>
	watch.idleSince.getTime() +
	settings.warnDays * DAY_MS +
	(downOf(hunt) - watch.idleDown);

/**
 * When the card goes back if its holder does not play until then: after the
 * days without play, but never before a new holder had their hours, and never
 * within a day of the notice.
 */
export function leavesAt(
	hunt: HuntDoc,
	watch: HuntWatch,
	settings: HuntSettingsDoc,
	now: Date
): Date {
	const down = downOf(hunt);
	const idle =
		watch.idleSince.getTime() +
		settings.returnDays * DAY_MS +
		(down - watch.idleDown);
	const grace =
		watch.graceAt.getTime() +
		settings.newHolderHours * HOUR_MS +
		(down - watch.graceDown);
	const told = watch.warnedAt?.getTime() ?? now.getTime();
	// Not told yet and not due to be told: the notice will be in time.
	const notice =
		watch.warnedAt || warnsAt(hunt, watch, settings) <= now.getTime()
			? told + NOTICE_MS
			: 0;
	return new Date(Math.max(idle, grace, notice));
}

/* ---------------------------------- watch --------------------------------- */

/** The clock of a card whose holder is new, or that had none yet. */
async function newWatch(
	hunt: HuntDoc,
	card: HuntCardDoc,
	copy: CardCopy,
	steamId: string,
	now: Date
): Promise<HuntWatch | null> {
	const today = utcDay(now);
	const start = await playedSince(steamId, { active: 0, day: today }, now);
	if (!start) {
		return null;
	}
	const down = downOf(hunt);
	const holder = copy.userId;
	const old = card.watch;
	if (!old) {
		const foundAt = card.foundAt ?? now;
		const gotAt = card.foundBy?.equals(holder) ? foundAt : now;
		return {
			...start.mark,
			gotAt,
			graceAt: gotAt,
			graceDown: down,
			holder,
			idleDown: down,
			idleSince: foundAt,
			seen: [holder],
			steamId,
			warnedAt: null,
		};
	}
	// The days without play go on: passing a card on starts nothing new. The
	// hours of a new holder come once, and not to whoever gets it back.
	const again = old.seen.some((id) => id.equals(holder));
	return {
		...start.mark,
		gotAt: now,
		graceAt: again ? old.graceAt : now,
		graceDown: again ? old.graceDown : down,
		holder,
		idleDown: old.idleDown,
		idleSince: old.idleSince,
		seen: again ? old.seen : [...old.seen, holder],
		steamId,
		warnedAt: again ? (old.warnedAt ?? null) : null,
	};
}

const steamIdOf = async (copy: CardCopy): Promise<string | null> => {
	if (copy.steamId) {
		return copy.steamId;
	}
	const profile = await ProfileModel.findOne(
		{ userId: copy.userId },
		{ steamId: 1 }
	).lean<{ steamId?: string }>();
	return profile?.steamId ?? null;
};

export interface Look {
	banned: boolean;
	copy: CardCopy;
	/** Null: play time can't be read, so the card stays. */
	watch: HuntWatch | null;
}

/** What there is to know of a found card now. Writes nothing. */
export async function lookAt(
	hunt: HuntDoc,
	card: HuntCardDoc,
	now: Date
): Promise<Look | null> {
	const copy = await findCopy(card);
	if (!copy) {
		return null;
	}
	const [banned = false] = await bannedAmong(
		[{ steamId: copy.steamId, userId: copy.userId }],
		now
	);
	const old = card.watch;
	if (!old?.holder.equals(copy.userId)) {
		const steamId = await steamIdOf(copy);
		return {
			banned,
			copy,
			watch: steamId ? await newWatch(hunt, card, copy, steamId, now) : null,
		};
	}
	const played = await playedSince(old.steamId, old, now);
	if (!played) {
		return { banned, copy, watch: null };
	}
	return {
		banned,
		copy,
		watch:
			played.seconds < KEEP_SECONDS
				? old
				: {
						...old,
						...played.mark,
						idleDown: downOf(hunt),
						idleSince: now,
						seen: [old.holder],
						warnedAt: null,
					},
	};
}

/** Only while the card is where and whose it was when it was read. */
const unchanged = (card: HuntCardDoc) => ({
	_id: card._id,
	serial: card.serial,
	...(card.watch
		? {
				"watch.holder": card.watch.holder,
				"watch.idleSince": card.watch.idleSince,
				"watch.warnedAt": card.watch.warnedAt ?? null,
			}
		: { watch: null }),
});

/** Writes the new clock, and the notice with it when one is due. */
async function saveWatch(
	hunt: HuntDoc,
	card: HuntCardDoc,
	watch: HuntWatch,
	settings: HuntSettingsDoc,
	now: Date
): Promise<boolean> {
	const isNew = !card.watch?.holder.equals(watch.holder);
	const warn =
		settings.returns &&
		(watch.warnedAt ? isNew : warnsAt(hunt, watch, settings) <= now.getTime());
	const next = warn ? { ...watch, warnedAt: watch.warnedAt ?? now } : watch;
	if (next === card.watch) {
		return false;
	}
	return await withTransaction(async (session) => {
		const res = await HuntCardModel.updateOne(
			unchanged(card),
			{ $set: { watch: next } },
			{ session }
		);
		if (res.matchedCount === 0 || !warn) {
			return false;
		}
		await tellHolder(
			next.holder,
			warnNote(card.card, leavesAt(hunt, next, settings, now)),
			session
		);
		return true;
	});
}

/* ----------------------------------- run ---------------------------------- */

/**
 * Take this minute, and count the time our servers were away. Null when
 * another run has it already.
 */
async function tick(hunt: HuntDoc, now: Date): Promise<HuntDoc | null> {
	const gap = hunt.tickAt ? now.getTime() - hunt.tickAt.getTime() : 0;
	if (hunt.tickAt && gap < JUST_NOW_MS) {
		return null;
	}
	const away = gap > GAP_MS || (await liveServers(now)).length === 0;
	return await HuntModel.findOneAndUpdate(
		{ _id: hunt._id, state: "running", tickAt: hunt.tickAt ?? null },
		{ $inc: { downMs: away ? gap : 0 }, $set: { tickAt: now } },
		{ returnDocument: "after" }
	).lean<HuntDoc>();
}

/** A card to take back from its holder, and why. */
export interface DueCard {
	card: HuntCardDoc;
	why: "banned" | "idle";
}

export interface HuntWatchStats {
	due: DueCard[];
	/** Cards that could not be looked at; the next minute tries again. */
	failed: unknown[];
	/** The hunt as it is after this look; null when there was nothing to do. */
	hunt: HuntDoc | null;
	warned: number;
}

interface Round {
	/** Play time comes in; without it only a ban counts. */
	counted: boolean;
	hunt: HuntDoc;
	now: Date;
	settings: HuntSettingsDoc;
}

async function watchCard(
	card: HuntCardDoc,
	{ counted, hunt, now, settings }: Round
): Promise<{ warned: boolean; why: DueCard["why"] | null }> {
	const quiet = { warned: false, why: null };
	const look = await lookAt(hunt, card, now);
	if (!look) {
		return quiet;
	}
	if (look.banned && settings.returns) {
		return { warned: false, why: "banned" };
	}
	if (!(look.watch && counted)) {
		return quiet;
	}
	const warned = await saveWatch(hunt, card, look.watch, settings, now);
	const due =
		settings.returns &&
		look.watch === card.watch &&
		card.watch.warnedAt &&
		leavesAt(hunt, card.watch, settings, now) <= now;
	return { warned, why: due ? "idle" : null };
}

/** One round of the minute job: the cards that are due come back as `due`. */
export async function watchCards(
	now: Date = new Date()
): Promise<HuntWatchStats> {
	const stats: HuntWatchStats = { due: [], failed: [], hunt: null, warned: 0 };
	const running = await runningHunt();
	stats.hunt = running && (await tick(running, now));
	const { hunt } = stats;
	if (!hunt) {
		return stats;
	}
	const [counted, settings] = await Promise.all([
		playIsCounted(now),
		huntSettings(),
	]);
	const round = { counted, hunt, now, settings };
	const found = (await cardsOf(hunt._id)).filter(
		(card) => typeof card.serial === "number"
	);
	for (const card of found) {
		try {
			// biome-ignore lint/performance/noAwaitInLoops: nine cards at most, a few indexed reads each
			const { warned, why } = await watchCard(card, round);
			stats.warned += warned ? 1 : 0;
			if (why) {
				stats.due.push({ card, why });
			}
		} catch (error) {
			stats.failed.push(error);
		}
	}
	return stats;
}

/** When each card of `userId` goes back if they don't play; staff turned it on. */
export const leavesOf = (
	hunt: HuntDoc,
	cards: readonly HuntCardDoc[],
	userId: Id,
	settings: HuntSettingsDoc,
	now: Date
): { at: string; card: number }[] =>
	settings.returns
		? cards.flatMap(({ card, watch }) =>
				watch?.holder.equals(userId)
					? [{ at: leavesAt(hunt, watch, settings, now).toISOString(), card }]
					: []
			)
		: [];
