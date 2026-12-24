import { describe, expect, test } from "bun:test";

import { allUnknown, bossSearch, readBossState } from "./legends-boss-url";

const params = (text: string) => new URLSearchParams(text);

describe("readBossState", () => {
	test("defaults while closed", () => {
		expect(readBossState(params(""), 7)).toEqual({
			order: "desc",
			slot: null,
			sort: "damage",
			view: "players",
		});
	});

	test("reads the params and drops bad ones", () => {
		expect(
			readBossState(
				params("boss=3&bossView=time&bossSort=kills&bossOrder=asc"),
				7
			)
		).toEqual({
			order: "asc",
			slot: 3,
			sort: "kills",
			view: "time",
		});
		const bad = readBossState(
			params("boss=9&bossView=x&bossSort=y&bossOrder=z"),
			7
		);
		expect(bad.slot).toBeNull();
		expect(bad.view).toBe("players");
		expect(bad.sort).toBe("damage");
		expect(bad.order).toBe("desc");
	});
});

describe("bossSearch", () => {
	test("keeps other params and leaves defaults out", () => {
		expect(
			bossSearch("x=1&bossView=time", {
				order: "desc",
				slot: 2,
				sort: "damage",
				view: "players",
			})
		).toBe("?x=1&boss=2");
	});

	test("closing clears every boss param", () => {
		expect(
			bossSearch("boss=2&bossView=time&bossSort=kills", {
				order: "asc",
				slot: null,
				sort: "kills",
				view: "time",
			})
		).toBe("");
	});

	test("round trip", () => {
		const state = {
			order: "asc",
			slot: 4,
			sort: "lastAt",
			view: "breakdown",
		} as const;
		expect(readBossState(params(bossSearch("", state)), 7)).toEqual(state);
	});
});

describe("allUnknown", () => {
	test("only the not known row", () => {
		expect(allUnknown([{ key: null }])).toBe(true);
		expect(allUnknown([{ key: null }, { key: "scout" }])).toBe(false);
	});
});
