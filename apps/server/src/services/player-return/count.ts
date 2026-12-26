// Turns the joins and the play time of one UTC day into totals (#2091). Pure:
// the reads are in ./days.ts.
import {
	BACK_WINDOWS,
	type BackWindow,
	CAME_BACK_SECONDS,
	dayAfter,
	GOT_IN_SECONDS,
	type PlayerSegment,
	STAYED_SECONDS,
} from "@hype/contracts/player-return";

export interface DayJoin {
	/** Got into the game before leaving; missing: not recorded. */
	entered?: boolean | null;
	launcher?: boolean | null;
	loadSeconds?: number | null;
	map?: string | null;
	server?: string | null;
	serverId?: unknown;
	steamId: string;
}

export interface DayPlay {
	afk?: number | null;
	day: string;
	steamId: string;
	total?: number | null;
}

export interface DayRow {
	back1: number;
	back3: number;
	back7: number;
	connected: number;
	gotIn: number;
	joinsLeft: number;
	joinsRecorded: number;
	launcher: boolean | null;
	loads: number[];
	map: string;
	modes: string[];
	played10: number;
	segment: PlayerSegment;
	serverId: string;
	serverName: string;
}

export interface DayInput {
	day: string;
	/** Oldest first. */
	joins: readonly DayJoin[];
	/** Players with a join on record before the day. */
	known: ReadonlySet<string>;
	/** `dayPlayer()` of every later day a player joined on. */
	laterJoins: ReadonlySet<string>;
	modesOf: (serverId: string, map: string) => string[];
	/** Play time of the day and the days of the windows. */
	plays: readonly DayPlay[];
}

/** The key of one player on one day. */
export const dayPlayer = (day: string, steamId: string): string =>
	`${day} ${steamId}`;

const seconds = (value: number | null | undefined): number =>
	Math.max(0, value ?? 0);
const awake = (play: DayPlay | undefined): number =>
	Math.max(0, seconds(play?.total) - seconds(play?.afk));

function addLoading(row: DayRow, join: DayJoin): void {
	if (typeof join.entered !== "boolean") {
		return;
	}
	row.joinsRecorded += 1;
	if (!join.entered) {
		row.joinsLeft += 1;
	} else if (typeof join.loadSeconds === "number") {
		row.loads.push(Math.round(join.loadSeconds));
	}
}

/**
 * One row a segment, server, map and launcher answer. A player counts once, in
 * the row of the day's first join, so the players of the rows add up. Loading
 * counts joins, each in the row of its own server and map.
 */
export function countRows(input: DayInput): DayRow[] {
	const { day, known, laterJoins } = input;
	const plays = new Map(
		input.plays.map((play) => [dayPlayer(play.day, play.steamId), play])
	);
	const rows = new Map<string, DayRow>();
	const seen = new Set<string>();

	const rowOf = (join: DayJoin): DayRow => {
		const segment = known.has(join.steamId) ? "returning" : "new";
		const serverId = join.serverId ? String(join.serverId) : "";
		const map = join.map ?? "";
		const launcher = join.launcher ?? null;
		const key = JSON.stringify([segment, serverId, map, launcher]);
		let row = rows.get(key);
		if (!row) {
			row = {
				back1: 0,
				back3: 0,
				back7: 0,
				connected: 0,
				gotIn: 0,
				joinsLeft: 0,
				joinsRecorded: 0,
				launcher,
				loads: [],
				map,
				modes: input.modesOf(serverId, map),
				played10: 0,
				segment,
				serverId,
				serverName: "",
			};
			rows.set(key, row);
		}
		row.serverName = join.server || row.serverName;
		return row;
	};

	// Came back: joined again on a later day of the window, and played.
	const cameBack = (steamId: string, window: BackWindow): boolean => {
		for (let n = 1; n <= window; n += 1) {
			const key = dayPlayer(dayAfter(day, n), steamId);
			if (laterJoins.has(key) && awake(plays.get(key)) >= CAME_BACK_SECONDS) {
				return true;
			}
		}
		return false;
	};

	for (const join of input.joins) {
		const row = rowOf(join);
		addLoading(row, join);
		if (seen.has(join.steamId)) {
			continue;
		}
		seen.add(join.steamId);
		row.connected += 1;
		const play = plays.get(dayPlayer(day, join.steamId));
		if (seconds(play?.total) < GOT_IN_SECONDS) {
			continue;
		}
		row.gotIn += 1;
		if (awake(play) >= STAYED_SECONDS) {
			row.played10 += 1;
		}
		for (const window of BACK_WINDOWS) {
			if (cameBack(join.steamId, window)) {
				row[`back${window}`] += 1;
			}
		}
	}
	for (const row of rows.values()) {
		// In size order, so a row says nothing about who joined when.
		row.loads.sort((a, b) => a - b);
	}
	return [...rows.values()];
}

/** The middle value, null without any. */
export function medianOf(values: readonly number[]): number | null {
	if (values.length === 0) {
		return null;
	}
	const sorted = [...values].sort((a, b) => a - b);
	const middle = Math.floor(sorted.length / 2);
	const upper = sorted[middle] ?? 0;
	return sorted.length % 2 === 1
		? upper
		: Math.round(((sorted[middle - 1] ?? 0) + upper) / 2);
}
