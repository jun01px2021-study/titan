// The Play page's "Live now" row (#892): Legend of the day, Daily raid and
// Community goal, each only while its event runs. Pure, so the hide rules,
// the grid and the times are tested without a page (live-now-model.test.ts).
// Data: the one live feed the launcher's Home row reads too
// (GET /api/play/live, packages/contracts/src/play-live.ts).
import type { Legend } from "@hype/contracts/legends-hunt";
import type {
	PlayLive,
	PlayLiveGoal,
	PlayLiveRaid,
} from "@hype/contracts/play-live";

import { bestRow, type Row } from "../browser-model";
import { isOnline } from "../server-status";

/** What each card shows; null hides that card. */
export interface LiveNowCards {
	/** The community week, while it is active or in Overtime (#1970). */
	goal: PlayLiveGoal | null;
	/** The awake legend at the front of the hunt. */
	legend: Legend | null;
	/** Today's daily raid. */
	raid: PlayLiveRaid | null;
}

/**
 * The hide rules (the feed applies them too): no awake legend, no legend
 * card; no raid today, no raid card; no community week or one that is
 * neither active nor in Overtime, no goal card.
 */
export function liveNowCards(feed: PlayLive | null): LiveNowCards {
	return {
		goal:
			feed?.goal && (feed.goal.status === "active" || feed.goal.overtime)
				? feed.goal
				: null,
		legend: feed?.legend?.status === "awake" ? feed.legend : null,
		raid: feed?.raid ?? null,
	};
}

/** How many cards are live (0 hides the whole row, with no gap). */
export const liveNowCount = (cards: LiveNowCards): number =>
	[cards.legend, cards.raid, cards.goal].filter((card) => card !== null).length;

/**
 * The row's grid: three cards put the wider legend card first on a desktop
 * and over the other two on a tablet; two share the width; one takes it all.
 * Always one column on a phone.
 */
export function liveNowGrid(count: number): {
	grid: string;
	legendSpan: string;
} {
	if (count >= 3) {
		return {
			grid: "grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr]",
			legendSpan: "sm:col-span-2 lg:col-span-1",
		};
	}
	if (count === 2) {
		return { grid: "grid gap-3 sm:grid-cols-2", legendSpan: "" };
	}
	return { grid: "grid gap-3", legendSpan: "" };
}

/**
 * Time left in plain words: "3 d 14 h", "14 h 39 min", "5 min". Null once it
 * has passed or is unknown, so the line leaves it out (never "soon").
 */
export function timeLeft(ms: number): string | null {
	if (!Number.isFinite(ms) || ms <= 0) {
		return null;
	}
	const minutes = Math.ceil(ms / 60_000);
	const days = Math.floor(minutes / 1440);
	const hours = Math.floor((minutes % 1440) / 60);
	const mins = minutes % 60;
	if (days > 0) {
		return hours > 0 ? `${days} d ${hours} h` : `${days} d`;
	}
	if (hours > 0) {
		return mins > 0 ? `${hours} h ${mins} min` : `${hours} h`;
	}
	return `${mins} min`;
}

/** Robot servers, where legends spawn (titan-legends.sp: mvm_ maps). */
const legendServer = (row: Row): boolean =>
	isOnline(row) && (row.server.state?.map ?? "").startsWith("mvm_");

/** The best online server to fight the legend on, or null. */
export const legendJoinRow = (rows: readonly Row[]): Row | null =>
	bestRow(rows.filter(legendServer));

/** Online servers running today's daily raid. */
export const raidRows = (rows: readonly Row[]): Row[] =>
	rows.filter((row) => isOnline(row) && Boolean(row.server.dailyRaid));
