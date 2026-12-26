import { expect, test } from "bun:test";

import { serverChoices } from "./server-names";

const seen = (
	id: string,
	name: string,
	first: string | null,
	last: string | null
) => ({
	first,
	id,
	last,
	name,
});

test("a name of one server stays as it is", () => {
	expect(
		serverChoices([
			seen("2", "US | MvM", "2026-12-19", "2026-12-20"),
			seen("1", "HK | x1000", "2026-12-13", "2026-12-25"),
		])
	).toEqual([
		{ id: "1", name: "HK | x1000" },
		{ id: "2", name: "US | MvM" },
	]);
});

test("two servers of one name say on which days they had players", () => {
	expect(
		serverChoices([
			seen("1", "US | MvM", "2026-12-19", "2026-12-23"),
			seen("2", "US | MvM", "2026-12-21", "2026-12-21"),
		])
	).toEqual([
		{ id: "1", name: "US | MvM (19 Dec to 23 Dec)" },
		{ id: "2", name: "US | MvM (21 Dec)" },
	]);
});

test("a server without a counted player says so", () => {
	expect(
		serverChoices([
			seen("1", "US | MvM", "2026-12-19", "2026-12-23"),
			seen("2", "US | MvM", null, null),
		])
	).toEqual([
		{ id: "1", name: "US | MvM (19 Dec to 23 Dec)" },
		{ id: "2", name: "US | MvM (no players counted)" },
	]);
});

test("the same name and the same days are numbered", () => {
	const names = serverChoices([
		seen("b", "US | MvM", "2026-12-19", "2026-12-23"),
		seen("a", "US | MvM", "2026-12-19", "2026-12-23"),
	]);
	expect(names).toEqual([
		{ id: "a", name: "US | MvM (19 Dec to 23 Dec) (1)" },
		{ id: "b", name: "US | MvM (19 Dec to 23 Dec) (2)" },
	]);
});
