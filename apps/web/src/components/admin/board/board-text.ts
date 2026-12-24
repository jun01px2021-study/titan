// Words and filter values of the staff board (#497).
import {
	BOARD_COLUMN_LABELS,
	BOARD_COLUMNS,
	BOARD_MOVE_KINDS,
	BOARD_PAGE,
	BOARD_SEARCH_MAX,
	BOARD_SOURCE_LABELS,
	BOARD_SOURCES,
	type BoardCard,
	type BoardColumn,
	type BoardMoveKind,
	type BoardResponse,
	type BoardSource,
} from "@hype/contracts/staff-board";

export const BOARD_KEY = ["admin", "board"] as const;

/** The filters as the address keeps them ("" = every source). */
export const BOARD_FILTER_DEFAULTS = { column: "new", q: "", source: "" };
export type BoardFilterKey = keyof typeof BOARD_FILTER_DEFAULTS;

const pick = <T extends string>(
	value: string,
	values: readonly T[]
): T | undefined => values.find((v) => v === value);

/** The address's filters, checked: unknown values fall back to the default. */
export function readBoardFilters(f: Record<BoardFilterKey, string>) {
	return {
		/** The column a phone shows; wider screens show all of them. */
		column: pick<BoardColumn>(f.column, BOARD_COLUMNS) ?? "new",
		q: f.q.trim().slice(0, BOARD_SEARCH_MAX) || undefined,
		source: pick<BoardSource>(f.source, BOARD_SOURCES),
	};
}
export type BoardFilters = ReturnType<typeof readBoardFilters>;

/** Cards each column shows. */
export type BoardShown = Record<BoardColumn, number>;
export const FIRST_SHOWN: BoardShown = {
	done: BOARD_PAGE,
	"in-progress": BOARD_PAGE,
	new: BOARD_PAGE,
	waiting: BOARD_PAGE,
};

/** "All", then every source, with the open cards of each. */
export function sourceOptions(open: BoardResponse["open"] | undefined) {
	return [
		{
			count: open && BOARD_SOURCES.reduce((sum, s) => sum + open[s], 0),
			label: "All",
			value: "" as const,
		},
		...BOARD_SOURCES.map((value) => ({
			count: open?.[value],
			label: BOARD_SOURCE_LABELS[value],
			value,
		})),
	];
}

/** The columns as a phone's chips, with how many cards each has. */
export const columnOptions = (columns: BoardResponse["columns"] | undefined) =>
	BOARD_COLUMNS.map((value) => ({
		count: columns?.find((c) => c.column === value)?.total,
		label: BOARD_COLUMN_LABELS[value],
		value,
	}));

/** The kind to move, or null for a card that is only read here. */
export const moveKindOf = (card: BoardCard): BoardMoveKind | null =>
	pick(card.kind, BOARD_MOVE_KINDS) ?? null;

const ISSUE_HINTS: Record<BoardColumn, string> = {
	done: "Close it on GitHub",
	"in-progress": "Adds the label status:in-progress",
	new: "Takes the status labels off",
	waiting: "Adds the label status:blocked",
};

/** What moving the card there really does. */
export function moveHint(card: BoardCard, to: BoardColumn): string {
	if (card.kind === "issue") {
		return ISSUE_HINTS[to];
	}
	if (to === "done") {
		return "Closes it";
	}
	if (to === "waiting") {
		return "Waits for the player's answer";
	}
	if (to === "in-progress" && card.kind === "ticket" && !card.assignees[0]) {
		return "You take it";
	}
	if (card.column === "done") {
		return "Opens it again";
	}
	return card.column === "waiting"
		? "Needs our answer again"
		: "Nobody is on it any more";
}
