// Season documents: Season 1 opens for the current month when no season
// exists (so it is visible at launch), the next ones are opened as seasons
// end (rollover job, or the XP hook when it is the first to see a season).
// A stored season's `endsAt` is authoritative (staff can move it, #872).
import type { SeasonDto } from "@hype/contracts/progression";
import { type mongoose, SeasonModel, type SeasonStatus } from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { ambientSession } from "@hype/db/lib/tx";

import {
	monthStart,
	nextSeasonWindow,
	type SeasonWindow,
	seasonAfter,
	seasonName,
	seasonWindow,
} from "./clock";
import { seasonPlan } from "./plan-store";

export type ClientSession = mongoose.ClientSession;

export interface SeasonLean {
	endsAt: Date;
	frozenAt?: Date | null;
	name: string;
	number: number;
	players?: number;
	rewardsPaidAt?: Date | null;
	startsAt: Date;
	status: SeasonStatus;
}

const SEASON_FIELDS = {
	_id: 0,
	endsAt: 1,
	frozenAt: 1,
	name: 1,
	number: 1,
	players: 1,
	rewardsPaidAt: 1,
	startsAt: 1,
	status: 1,
} as const;

const opts = (session?: ClientSession) => (session ? { session } : {});

export function toSeasonDto(s: SeasonLean): SeasonDto {
	return {
		endsAt: s.endsAt.toISOString(),
		frozenAt: s.frozenAt ? s.frozenAt.toISOString() : null,
		name: s.name,
		number: s.number,
		players: s.players ?? 0,
		rewardsPaidAt: s.rewardsPaidAt ? s.rewardsPaidAt.toISOString() : null,
		startsAt: s.startsAt.toISOString(),
		status: s.status,
	};
}

/** Season 1's start, or null before any season exists. */
export async function firstSeasonStart(
	session?: ClientSession
): Promise<Date | null> {
	const first = await SeasonModel.findOne(
		{ number: 1 },
		{ _id: 0, startsAt: 1 },
		opts(session)
	).lean<{ startsAt: Date }>();
	return first?.startsAt ?? null;
}

/**
 * Create the season of `window` (idempotent: an existing document is kept as
 * is), with the name staff planned for it (#534) or "Season N".
 */
async function openSeason(
	window: SeasonWindow,
	session?: ClientSession
): Promise<void> {
	const plan = await seasonPlan(window.number, session);
	try {
		await SeasonModel.updateOne(
			{ number: window.number },
			{
				$setOnInsert: {
					endsAt: window.endsAt,
					name: plan?.name ?? seasonName(window.number),
					players: 0,
					startsAt: window.startsAt,
					status: "active",
				},
			},
			{ ...opts(session), upsert: true }
		);
	} catch (error) {
		// A concurrent opener won the race: the season exists, which is all we
		// need. Inside a transaction the error aborted it: let it retry.
		const inTransaction =
			session?.inTransaction() === true || ambientSession() !== null;
		if (!isDuplicateKeyError(error) || inTransaction) {
			throw error;
		}
	}
}

const WINDOW_FIELDS = {
	_id: 0,
	endsAt: 1,
	name: 1,
	number: 1,
	startsAt: 1,
} as const;

async function latestWindow(
	session?: ClientSession
): Promise<SeasonWindow | null> {
	return await SeasonModel.findOne({}, WINDOW_FIELDS, opts(session))
		.sort({ number: -1 })
		.lean<SeasonWindow>();
}

/**
 * The season running at `at`: the stored season whose [startsAt, endsAt)
 * holds it, else (past the latest stored one) the computed season that will
 * open then. Null before Season 1, or when no season exists yet. The stored
 * `endsAt` is authoritative, so a season staff extended keeps running.
 */
export async function seasonAtTime(
	at: Date,
	session?: ClientSession
): Promise<SeasonWindow | null> {
	const stored = await SeasonModel.findOne(
		{ endsAt: { $gt: at }, startsAt: { $lte: at } },
		WINDOW_FIELDS,
		opts(session)
	)
		.sort({ number: -1 })
		.lean<SeasonWindow>();
	if (stored) {
		return stored;
	}
	const latest = await latestWindow(session);
	if (!latest || at < latest.endsAt) {
		return null;
	}
	const next = seasonAfter(latest, at);
	const plan = await seasonPlan(next.number, session);
	return plan?.name ? { ...next, name: plan.name } : next;
}

/** Most seasons one call opens (catching up a long gap stays bounded). */
const MAX_OPEN = 1200;

/**
 * Make sure the season running at `now` has its document (and every season
 * before it, so numbers stay contiguous). With no season at all, the current
 * month becomes Season 1. Each new season starts where the stored one before
 * it ends. Returns the number (0 before Season 1) and the season at `now`.
 */
export async function ensureSeasons(
	now: Date,
	session?: ClientSession
): Promise<{ number: number; season: SeasonWindow | null }> {
	let latest = await latestWindow(session);
	if (!latest) {
		await openSeasonOne(now, session);
		latest = await latestWindow(session);
	}
	for (let i = 0; latest && i < MAX_OPEN && now >= latest.endsAt; i += 1) {
		const next = nextSeasonWindow(latest);
		// biome-ignore lint/performance/noAwaitInLoops: seasons open in order
		await openSeason(next, session);
		// A concurrent opener may have stored it first: its document wins.
		latest = (await seasonByNumber(next.number, session)) ?? next;
	}
	const season = await seasonAtTime(now, session);
	return { number: season?.number ?? 0, season };
}

function openSeasonOne(now: Date, session?: ClientSession): Promise<void> {
	return openSeason(seasonWindow(monthStart(now), 1), session);
}

/** The latest season (active, or frozen until the next opens); null before Season 1. */
export async function latestSeason(
	session?: ClientSession
): Promise<SeasonLean | null> {
	return await SeasonModel.findOne({}, SEASON_FIELDS, opts(session))
		.sort({ number: -1 })
		.lean<SeasonLean>();
}

export async function seasonByNumber(
	number: number,
	session?: ClientSession
): Promise<SeasonLean | null> {
	return await SeasonModel.findOne(
		{ number },
		SEASON_FIELDS,
		opts(session)
	).lean<SeasonLean>();
}

/** Every season, newest first (four a year: bounded). */
export async function listSeasons(): Promise<SeasonLean[]> {
	return await SeasonModel.find({}, SEASON_FIELDS)
		.sort({ number: -1 })
		.lean<SeasonLean[]>();
}
