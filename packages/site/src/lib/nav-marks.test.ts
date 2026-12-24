/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import type { News, SectionNews } from "@hype/contracts/whats-new";

import { markOfSections, marksByHref, NO_MARK, sumMarks } from "./nav-marks";

const section = (
	id: SectionNews["id"],
	count: number,
	claim = false
): SectionNews => ({
	at: "2026-12-23T00:00:00.000Z",
	claim,
	count,
	id,
	ids: [],
});

const news: News = {
	off: [],
	sections: [section("daily", 2), section("contract-market", 3)],
};

const contracts = {
	children: [
		{ href: "/contracts/daily" },
		{ href: "/contracts/campaign" },
		{ href: "/contracts/market" },
	],
	href: "/contracts",
};

describe("sidebar marks", () => {
	test("a group's number is the sum of its pages", () => {
		const marks = marksByHref(news, 0);
		expect(sumMarks([contracts], marks)).toEqual({
			claim: false,
			count: 5,
			why: ["2 new daily contracts", "3 new contracts"],
		});
		expect(sumMarks([{ href: "/contracts/daily" }], marks).count).toBe(2);
		expect(sumMarks([{ href: "/contracts/campaign" }], marks)).toEqual(NO_MARK);
	});

	test("new items count on Inventory, and in a sum over rows", () => {
		const marks = marksByHref(news, 4);
		expect(sumMarks([{ href: "/inventory" }], marks).count).toBe(4);
		expect(sumMarks([contracts, { href: "/inventory" }], marks).count).toBe(9);
	});

	test("something to claim in one page marks its group", () => {
		const marks = marksByHref(
			{ off: [], sections: [section("daily", 0, true)] },
			0
		);
		expect(sumMarks([contracts], marks)).toEqual({ claim: true, count: 0 });
	});

	test("a page listed twice counts once", () => {
		const marks = marksByHref(news, 0);
		const twice = [contracts, { href: "/contracts/daily" }];
		expect(sumMarks(twice, marks).count).toBe(5);
	});

	test("sections of one page add up on it", () => {
		const marks = marksByHref(
			{ off: [], sections: [section("bought", 2), section("sold", 1)] },
			0
		);
		expect(sumMarks([{ href: "/market/orders" }], marks).count).toBe(3);
	});

	test("what waits goes to the page where it is done, with the reason", () => {
		const invites = {
			...section("guilds", 1, true),
			todo: [
				{ id: "a", kind: "guild-invite" as const },
				{ id: "b", kind: "guild-invite" as const },
			],
		};
		const marks = marksByHref({ off: [], sections: [invites] }, 0);
		expect(sumMarks([{ href: "/guilds" }], marks)).toEqual({
			claim: true,
			count: 1,
			why: ["A guild invited you", "1 new guild result"],
		});
	});

	test("a page without an entry is marked where `placeOf` says", () => {
		const marks = marksByHref(news, 0, (href) =>
			href === "/contracts/daily" ? "/contracts" : href
		);
		expect(sumMarks([{ href: "/contracts" }], marks).count).toBe(2);
		expect(sumMarks([contracts], marks).count).toBe(5);
	});

	test("a tab for several sections says every reason, what waits first", () => {
		const mark = markOfSections([
			section("daily", 120),
			{
				...section("dailies", 0, true),
				todo: [{ id: "visit", kind: "daily-reward" }],
			},
		]);
		expect(mark).toEqual({
			claim: true,
			count: 120,
			why: ["Your daily reward is ready", "99+ new daily contracts"],
		});
	});

	test("a section this page does not know is left out", () => {
		const later = section("later" as SectionNews["id"], 3);
		expect(marksByHref({ off: [], sections: [later] }, 0).size).toBe(0);
	});

	test("without an answer nothing is marked", () => {
		expect(sumMarks([contracts], marksByHref(undefined, 0))).toEqual(NO_MARK);
	});
});
