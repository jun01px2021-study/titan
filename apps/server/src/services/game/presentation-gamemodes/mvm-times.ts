// MvM wave and mission times (#1443): the best ranked time before this one, told
// to the game server in the event's result, and what each player did in a run.
// Times only compare within one mission, team size and x1000 setting, and runs
// with the extended upgrade list (#1640) only with each other.
import { NovusMissionCompletionModel, NovusWaveModel } from "@hype/db";

import type { EventCtx } from "../core/registry";
import type { ObjectId } from "../core/types";

export interface TimeField {
	/** The longer upgrade list was on: a group of its own. Rows without it have no value. */
	extendedUpgrades?: boolean;
	map: string;
	popfile: string;
	teamSize: number;
	x1000: boolean;
}

/** What a query asks for to find the rows a time of `field` compares with. */
export const sameGroup = (field: TimeField) => ({
	...field,
	extendedUpgrades: field.extendedUpgrades ? true : { $ne: true },
});

/** A saved time in seconds; without `exact` it is known to the second only. */
export interface SavedTime {
	exact?: boolean;
	time: number;
}

/** A saved time in milliseconds, or null when it was saved in whole seconds. */
export const exactMs = ({ exact, time }: SavedTime): number | null =>
	exact ? Math.round(time * 1000) : null;

/** The best time as the game server is told: whole seconds, and milliseconds. */
export const toldBest = (best: SavedTime | null) => ({
	best: best && Math.round(best.time),
	bestMs: best && exactMs(best),
});

const BEST_FIELDS = { _id: 0, exact: 1, time: 1 } as const;

export async function bestWave(
	ctx: EventCtx,
	field: TimeField,
	wave: number
): Promise<SavedTime | null> {
	return await NovusWaveModel.findOne(
		{ ...sameGroup(field), success: true, unranked: "", wave },
		BEST_FIELDS,
		{ session: ctx.session }
	)
		.sort({ time: 1 })
		.lean<SavedTime>();
}

export async function bestMission(
	ctx: EventCtx,
	field: TimeField
): Promise<SavedTime | null> {
	return await NovusMissionCompletionModel.findOne(
		{ ...sameGroup(field), unranked: "" },
		BEST_FIELDS,
		{ session: ctx.session }
	)
		.sort({ time: 1 })
		.lean<SavedTime>();
}

/** How a game server sends a wave's time. Older plugins send no milliseconds. */
interface SentWave {
	durationMs?: number;
	durationSec: number;
}

/** How a game server sends a mission's time. */
interface SentMission {
	durationSec: number;
	fightMs?: number;
	fightSec?: number;
}

/** The seconds a wave took, with the part of a second when it was sent. */
export const waveSeconds = ({ durationMs, durationSec }: SentWave): number =>
	durationMs === undefined ? durationSec : durationMs / 1000;

/**
 * The seconds a mission took: its won waves only, without lost tries and breaks.
 * Plugins from before that rule send the full run as `durationSec`.
 */
export const missionSeconds = (p: SentMission): number =>
	p.fightMs ? p.fightMs / 1000 : p.fightSec || p.durationSec;

/** True for a time sent in milliseconds; older rows have no value. */
export const isExact = (p: {
	durationMs?: number;
	fightMs?: number;
}): true | undefined =>
	p.durationMs !== undefined || p.fightMs ? true : undefined;

/** A ranked time that is the first or beats the best; an equal time does not. */
export function isRecord(
	run: { seconds: number; unranked?: string },
	best: SavedTime | null
): boolean {
	return run.unranked === "" && (best === null || run.seconds < best.time);
}

/** The classes a wave row says were played, lowest code first; none when unknown. */
export const classesOf = (row: {
	class?: number;
	classes?: number[];
}): number[] =>
	(row.classes?.length ? row.classes : [row.class ?? 0])
		.filter((code) => code > 0)
		.sort((a, b) => a - b);

/** The classes each player had in these rows. A player without one is left out. */
export function classesByPlayer(
	rows: readonly { class?: number; classes?: number[]; steamId: string }[]
): Map<string, number[]> {
	const out = new Map<string, number[]>();
	for (const row of rows) {
		const classes = [...(out.get(row.steamId) ?? []), ...classesOf(row)];
		if (classes.length > 0) {
			out.set(
				row.steamId,
				[...new Set(classes)].sort((a, b) => a - b)
			);
		}
	}
	return out;
}

/**
 * The largest team of the run's won waves, each player's number of them, and
 * the classes each played in the run, lost tries included (#1893).
 */
export async function runShare(
	ctx: EventCtx,
	sessionId: ObjectId
): Promise<{
	classes: Map<string, number[]>;
	teamSize: number;
	waves: Map<string, number>;
}> {
	const rows = await NovusWaveModel.find(
		{ sessionId },
		{
			_id: 0,
			class: 1,
			classes: 1,
			steamId: 1,
			success: 1,
			teamSize: 1,
			wave: 1,
		},
		{ session: ctx.session }
	).lean<
		{
			class?: number;
			classes?: number[];
			steamId: string;
			success?: boolean;
			teamSize?: number;
			wave: number;
		}[]
	>();
	const played = new Map<string, Set<number>>();
	let teamSize = 0;
	for (const row of rows.filter((r) => r.success)) {
		teamSize = Math.max(teamSize, row.teamSize ?? 0);
		const waves = played.get(row.steamId) ?? new Set<number>();
		waves.add(row.wave);
		played.set(row.steamId, waves);
	}
	return {
		classes: classesByPlayer(rows),
		teamSize,
		waves: new Map([...played].map(([id, waves]) => [id, waves.size])),
	};
}
