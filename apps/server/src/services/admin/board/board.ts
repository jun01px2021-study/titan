// The staff board (#497): GitHub issues, reported forum threads, support
// records and Discord on one kanban board. GET /api/admin/board.
//
// Everything is read from titan's own database: the sources once per few
// seconds for all viewers together, then filtered in memory for each request.
// Contract: @hype/contracts/staff-board; which column and which moves:
// ./state.ts; the moves themselves: ./move.ts.
import { hasRole } from "@hype/auth";
import {
	BOARD_COLUMNS,
	BOARD_SOURCES,
	type BoardCard,
	type BoardColumn,
	type BoardQuery,
	type BoardResponse,
	type BoardSource,
} from "@hype/contracts/staff-board";

import { cached, clearCache } from "../../stats/cache";
import { readCases } from "./cases";
import { readDiscord } from "./discord";
import { githubCopyState } from "./github-sync";
import { readIssues } from "./issues";
import type { BoardItem } from "./item";

const CACHE_KEY = "staff-board";
/** Short: another server may still show a moved card where it was. */
const CACHE_MS = 10_000;

interface Snapshot extends Pick<BoardResponse, "cut" | "github"> {
	items: BoardItem[];
}

async function readSnapshot(): Promise<Snapshot> {
	const [github, ...parts] = await Promise.all([
		githubCopyState(),
		readIssues(),
		readCases(),
		readDiscord(),
	]);
	const cut = new Set(parts.flatMap((part) => part.cut));
	return {
		cut: BOARD_SOURCES.filter((source) => cut.has(source)),
		github,
		items: parts.flatMap((part) => part.items),
	};
}

/** After a move: the next view reads the sources again. */
export const forgetBoard = (): void => clearCache(CACHE_KEY);

const WHITESPACE = /\s+/;
const NUMBER_WORD = /^#(\d+)$/;

/** Every word must be somewhere on the card; "#12" is a number, not "#123". */
export function boardSearch(q: string | undefined) {
	const words = (q ?? "").toLowerCase().split(WHITESPACE).filter(Boolean);
	return (card: BoardCard): boolean => {
		if (words.length === 0) {
			return true;
		}
		const text = [
			card.title,
			card.label,
			card.detail,
			card.priority,
			...card.labels,
			...card.assignees,
		]
			.join("\n")
			.toLowerCase();
		return words.every((word) => {
			const number = Number(NUMBER_WORD.exec(word)?.[1]);
			return number
				? card.number === number || card.issue?.number === number
				: text.includes(word);
		});
	};
}

/** Urgent first, then the newest change; finished cards by date alone. */
export function boardOrder(a: BoardCard, b: BoardCard): number {
	if (a.urgent !== b.urgent && a.column !== "done") {
		return a.urgent ? -1 : 1;
	}
	return b.updatedAt.localeCompare(a.updatedAt) || a.key.localeCompare(b.key);
}

/** An issue's labels are changed by admins, with titan's GitHub token. */
export const canMoveIssues = (role: string): boolean => hasRole(role, "admin");

/** The card as this viewer sees it: what they may do, and where the rest is. */
function forViewer(item: BoardItem, role: string, github: boolean): BoardCard {
	if (item.kind !== "issue") {
		return item;
	}
	if (item.column === "done") {
		return { ...item, where: "Reopen it on GitHub." };
	}
	if (!github) {
		return { ...item, moves: [], where: "Change its labels on GitHub." };
	}
	return canMoveIssues(role)
		? { ...item, where: "Close it on GitHub." }
		: {
				...item,
				moves: [],
				where: "Admins move it here. You can change its labels on GitHub.",
			};
}

/** The board as one viewer asked for it. */
export function buildBoard(
	{ cut, github, items }: Snapshot,
	role: string,
	{ limit, q, source }: BoardQuery
): BoardResponse {
	const found = items.filter(boardSearch(q));
	const open = Object.fromEntries(
		BOARD_SOURCES.map((s) => [
			s,
			found.filter((c) => c.source === s && c.column !== "done").length,
		])
	) as Record<BoardSource, number>;
	const shown = source ? found.filter((c) => c.source === source) : found;
	return {
		columns: BOARD_COLUMNS.map((column: BoardColumn) => {
			const cards = shown.filter((c) => c.column === column).sort(boardOrder);
			return {
				cards: cards
					.slice(0, limit)
					.map((card) => forViewer(card, role, github.enabled)),
				column,
				total: cards.length,
			};
		}),
		cut,
		github,
		open,
	};
}

export async function getBoard(
	role: string,
	query: BoardQuery
): Promise<BoardResponse> {
	return buildBoard(
		await cached(CACHE_KEY, CACHE_MS, readSnapshot),
		role,
		query
	);
}
