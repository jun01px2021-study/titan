// Who is a maniac (#779): the pure part, from day buckets to players per
// title. maniac.ts reads the buckets and hands the titles out.
//
// A window is `windowDays` UTC days up to and including its last day. A
// player qualifies for a title with `minMinutesPerDay` active minutes for
// each day of the window that has any active time recorded: 20 minutes a day
// is 100 minutes in the first five days and 10 hours once 30 are recorded.
// The first `topPlayers` of them are in, and nobody is while they are fewer
// than `minHolders`.
//
// The grace needs no state of its own. A player keeps the title while they
// were in at the end of any of the last `graceDays` days, so the same buckets
// give the same answer every time. A change of the numbers applies to those
// days too: it takes effect at once.
import type { ManiacSettings } from "@hype/contracts/maniac";
import {
	isActiveClass,
	maniacIdOfMode,
	OVERALL_MANIAC_ID,
} from "@hype/contracts/maniac-titles";

import { addDays } from "./periods";

/** The active seconds of one player on one UTC day. */
export interface PlayRow {
	/** By class name. */
	classes?: Record<string, number>;
	day: string;
	/** By mode id. */
	modes?: Record<string, number>;
	steamId: string;
}

export interface RankedPlayer {
	seconds: number;
	steamId: string;
}

export interface ManiacWindow {
	minimumSeconds: number;
	/** Title id → who is over the minimum, most active first. */
	qualified: Map<string, RankedPlayer[]>;
	recordedDays: number;
}

const secondsOf = (part: Record<string, number> | undefined) =>
	Object.entries(part ?? {}).filter(([, seconds]) => seconds > 0);

/** The days with any active time: the ones a minimum is asked for. */
export const recordedDaysOf = (rows: readonly PlayRow[]): Set<string> =>
	new Set(
		rows.filter((row) => secondsOf(row.classes).length > 0).map((r) => r.day)
	);

/** [title id, seconds] of one day of one player. */
function titleSeconds(row: PlayRow): [string, number][] {
	const classes = secondsOf(row.classes).filter(([id]) => isActiveClass(id));
	const modes = secondsOf(row.modes).flatMap(([mode, s]) => {
		const id = maniacIdOfMode(mode);
		return id ? [[id, s] as [string, number]] : [];
	});
	const all = classes.reduce((sum, [, seconds]) => sum + seconds, 0);
	return [[OVERALL_MANIAC_ID, all], ...classes, ...modes];
}

const byTime = (a: RankedPlayer, b: RankedPlayer) =>
	b.seconds - a.seconds || a.steamId.localeCompare(b.steamId);

/** The window that ends on `lastDay`. `recorded`: days of all players. */
export function rankWindow(
	rows: readonly PlayRow[],
	recorded: ReadonlySet<string>,
	lastDay: string,
	settings: ManiacSettings
): ManiacWindow {
	const firstDay = addDays(lastDay, 1 - settings.windowDays);
	const inside = (day: string) => day >= firstDay && day <= lastDay;
	const recordedDays = [...recorded].filter(inside).length;
	const minimumSeconds = settings.minMinutesPerDay * 60 * recordedDays;

	const totals = new Map<string, Map<string, number>>();
	for (const row of rows) {
		if (!inside(row.day)) {
			continue;
		}
		for (const [id, seconds] of titleSeconds(row)) {
			const players = totals.get(id) ?? new Map<string, number>();
			players.set(row.steamId, (players.get(row.steamId) ?? 0) + seconds);
			totals.set(id, players);
		}
	}

	const qualified = new Map<string, RankedPlayer[]>();
	for (const [id, players] of totals) {
		const over = [...players]
			.map(([steamId, seconds]) => ({ seconds, steamId }))
			.filter((p) => p.seconds > 0 && p.seconds >= minimumSeconds)
			.sort(byTime)
			.slice(0, settings.topPlayers);
		if (over.length > 0) {
			qualified.set(id, over);
		}
	}
	return { minimumSeconds, qualified, recordedDays };
}

/** Title id → the players it goes to: nobody below `minHolders`. */
export function winnersOf(
	window: ManiacWindow,
	settings: ManiacSettings
): Map<string, Set<string>> {
	return new Map(
		[...window.qualified]
			.filter(([, players]) => players.length >= settings.minHolders)
			.map(([id, players]) => [id, new Set(players.map((p) => p.steamId))])
	);
}

export interface ManiacStandings {
	/** Title id → who may keep it: in now, or within the grace. */
	keep: Map<string, Set<string>>;
	window: ManiacWindow;
	/** Title id → who gets it now. */
	winners: Map<string, Set<string>>;
}

export function maniacStandings(
	rows: readonly PlayRow[],
	recorded: ReadonlySet<string>,
	lastDay: string,
	settings: ManiacSettings
): ManiacStandings {
	const window = rankWindow(rows, recorded, lastDay, settings);
	const winners = winnersOf(window, settings);
	const keep = new Map([...winners].map(([id, ids]) => [id, new Set(ids)]));
	for (let back = 1; back <= settings.graceDays; back += 1) {
		const day = addDays(lastDay, -back);
		const before = rankWindow(rows, recorded, day, settings);
		for (const [id, ids] of winnersOf(before, settings)) {
			keep.set(id, new Set([...(keep.get(id) ?? []), ...ids]));
		}
	}
	return { keep, window, winners };
}
