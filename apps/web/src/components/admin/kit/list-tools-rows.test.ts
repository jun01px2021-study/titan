import { describe, expect, test } from "bun:test";
import { byText } from "@hype/contracts/list-options";

import {
	ALL,
	applyListTools,
	byNewest,
	type ListFilter,
	type ListSort,
} from "./list-tools-rows";

interface Row {
	name: string;
	on: boolean;
	savedAt: string | null;
}

const ROWS: Row[] = [
	{ name: "Server 10", on: true, savedAt: null },
	{ name: "Server 2", on: false, savedAt: "2026-12-01T00:00:00Z" },
	{ name: "Arena", on: true, savedAt: "2026-12-20T00:00:00Z" },
];
const sorts: ListSort<Row>[] = [
	{ label: "As sent", value: "sent" },
	{ compare: byText((r) => r.name), label: "Name", value: "name" },
	{
		compare: (a, b) => byNewest(a.savedAt, b.savedAt),
		label: "Saved last",
		value: "saved",
	},
];
const filters: ListFilter<Row>[] = [
	{ label: "On", match: (r) => r.on, value: "on" },
];

const names = (q: string, show: string, sort: string) =>
	applyListTools(
		ROWS,
		{ q, show, sort },
		{ filters, sorts, textOf: (r) => r.name }
	).map((r) => r.name);

describe("applyListTools", () => {
	test("keeps every row in the server's order by default", () => {
		expect(names("", ALL, "sent")).toEqual(["Server 10", "Server 2", "Arena"]);
	});

	test("searches every word, then filters", () => {
		expect(names("SERV", ALL, "sent")).toEqual(["Server 10", "Server 2"]);
		expect(names("serv", "on", "sent")).toEqual(["Server 10"]);
		expect(names("server arena", ALL, "sent")).toEqual([]);
	});

	test("sorts by name and by time, without a time last", () => {
		expect(names("", ALL, "name")).toEqual(["Arena", "Server 2", "Server 10"]);
		expect(names("", ALL, "saved")).toEqual(["Arena", "Server 2", "Server 10"]);
	});

	test("an unknown sort or filter from the address changes nothing", () => {
		expect(names("", "nope", "nope")).toEqual([
			"Server 10",
			"Server 2",
			"Arena",
		]);
	});

	test("does not reorder the list it was given", () => {
		names("", ALL, "name");
		expect(ROWS[0]?.name).toBe("Server 10");
	});
});
