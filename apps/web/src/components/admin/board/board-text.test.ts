// The staff board's words (#497): what a move says it does, and filters from
// an address nobody checked.
import { describe, expect, test } from "bun:test";
import type { BoardCard } from "@hype/contracts/staff-board";

import {
	BOARD_FILTER_DEFAULTS,
	moveHint,
	moveKindOf,
	readBoardFilters,
	sourceOptions,
} from "./board-text";

const card = (patch: Partial<BoardCard>): BoardCard => ({
	assignees: [],
	column: "new",
	detail: null,
	href: "/admin/tickets/12",
	issue: null,
	key: "ticket:12",
	kind: "ticket",
	label: "Ticket #12",
	labels: [],
	moves: ["in-progress", "waiting", "done"],
	number: 12,
	priority: null,
	source: "ticket",
	title: "Help",
	updatedAt: "2026-12-24T08:00:00.000Z",
	urgent: false,
	where: null,
	...patch,
});

describe("board filters", () => {
	test("unknown values of an address fall back to the default", () => {
		expect(readBoardFilters(BOARD_FILTER_DEFAULTS)).toEqual({
			column: "new",
			q: undefined,
			source: undefined,
		});
		expect(
			readBoardFilters({ column: "later", q: "  bot ", source: "mail" })
		).toEqual({ column: "new", q: "bot", source: undefined });
		expect(
			readBoardFilters({ column: "waiting", q: "", source: "github" })
		).toEqual({ column: "waiting", q: undefined, source: "github" });
	});

	test("a search is never longer than the API takes", () => {
		const { q } = readBoardFilters({
			...BOARD_FILTER_DEFAULTS,
			q: "x".repeat(500),
		});
		expect(q).toHaveLength(100);
	});

	test("All counts the open cards of every source", () => {
		const [all] = sourceOptions({ discord: 1, forum: 2, github: 3, ticket: 4 });
		expect(all).toMatchObject({ count: 10, label: "All" });
	});
});

describe("board moves", () => {
	test("a ticket nobody has is taken by whoever moves it", () => {
		expect(moveHint(card({}), "in-progress")).toBe("You take it");
		expect(
			moveHint(card({ assignees: ["Ann"], column: "waiting" }), "in-progress")
		).toBe("Needs our answer again");
	});

	test("a report that is opened again says so", () => {
		const report = card({ column: "done", kind: "report" });
		expect(moveHint(report, "new")).toBe("Opens it again");
	});

	test("an issue names the label that changes", () => {
		const issue = card({ kind: "issue", source: "github" });
		expect(moveHint(issue, "waiting")).toBe("Adds the label status:blocked");
	});

	test("Discord cards are read only", () => {
		expect(moveKindOf(card({ kind: "relay" }))).toBeNull();
		expect(moveKindOf(card({ kind: "feed" }))).toBeNull();
		expect(moveKindOf(card({ kind: "bug" }))).toBe("bug");
	});
});
