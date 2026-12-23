// The lines on the console page (titantf/titan#1748): new ones joined to the
// ones already there, several servers in one list by time. Pure, so it is
// tested without a browser.
import type {
	ConsoleFeedPart,
	ConsoleLine,
} from "@hype/contracts/server-console";

import { zonedFormat } from "@/lib/zone";

export interface ConsoleRow extends ConsoleLine {
	/** Its place in time: never before an earlier line of the same server. */
	at: number;
	serverId: string;
}

export interface FeedState {
	/** The last number read, per server. */
	cursors: Readonly<Record<string, number>>;
	rows: readonly ConsoleRow[];
	/** When each server last sent anything. */
	seenAt: Readonly<Record<string, string | null>>;
}

export const NO_FEED: FeedState = { cursors: {}, rows: [], seenAt: {} };
/** The page holds this many lines; older ones are read again when asked for. */
export const FEED_MAX = 10_000;

const inOrder = (a: ConsoleRow, b: ConsoleRow) =>
	a.at - b.at || a.serverId.localeCompare(b.serverId) || a.seq - b.seq;

/** Lines of one server as rows; `from` is the time of the line before them. */
export function rowsOf(
	serverId: string,
	lines: readonly ConsoleLine[],
	from = 0
): ConsoleRow[] {
	let at = from;
	return lines.map((line) => {
		at = Math.max(at, line.t);
		return { ...line, at, serverId };
	});
}

/** Rows of several servers in one list, each line once. */
export function joinRows(
	...lists: readonly (readonly ConsoleRow[])[]
): ConsoleRow[] {
	const byKey = new Map<string, ConsoleRow>();
	for (const row of lists.flat()) {
		byKey.set(rowKey(row), row);
	}
	return [...byKey.values()].sort(inOrder);
}

export const rowKey = (row: Pick<ConsoleRow, "seq" | "serverId">) =>
	`${row.serverId}:${row.seq}`;

/** Add what one read brought. The same `rows` when no line is new. */
export function mergeFeed(
	state: FeedState,
	parts: readonly ConsoleFeedPart[]
): FeedState {
	const cursors = { ...state.cursors };
	const seenAt = { ...state.seenAt };
	let { rows } = state;
	for (const part of parts) {
		const { serverId } = part;
		const cursor = cursors[serverId] ?? 0;
		const restart = part.gap && cursor > 0;
		if (restart) {
			rows = rows.filter((row) => row.serverId !== serverId);
		}
		const fresh = restart
			? part.lines
			: part.lines.filter((line) => line.seq > cursor);
		if (fresh.length > 0) {
			const last = rows.findLast((row) => row.serverId === serverId);
			rows = [...rows, ...rowsOf(serverId, fresh, last?.at)];
		}
		cursors[serverId] = part.cursor;
		seenAt[serverId] = part.seenAt;
	}
	return {
		cursors,
		rows: rows === state.rows ? rows : [...rows].sort(inOrder).slice(-FEED_MAX),
		seenAt,
	};
}

/** How many of `rows` came after the ones a held view shows. */
export function newSince(
	rows: readonly ConsoleRow[],
	cursors: FeedState["cursors"]
): number {
	return rows.filter((row) => row.seq > (cursors[row.serverId] ?? 0)).length;
}

const CLOCK = zonedFormat("en-GB", {
	hour: "2-digit",
	hourCycle: "h23",
	minute: "2-digit",
	second: "2-digit",
});
/** "18:04:09", in the viewer's zone. */
export const lineClock = (t: number) => CLOCK.format(new Date(t));

/**
 * The lines as text, to copy or save: UTC time, the server's name when there
 * are several, and who sent a command.
 */
export const consoleText = (
	rows: readonly ConsoleRow[],
	names: ReadonlyMap<string, string> | null
): string =>
	rows
		.map((row) =>
			[
				new Date(row.t).toISOString(),
				names ? `[${names.get(row.serverId) ?? row.serverId}]` : "",
				row.by ? `${row.by}:` : "",
				row.text,
			]
				.filter(Boolean)
				.join(" ")
		)
		.join("\n");
