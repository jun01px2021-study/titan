/// <reference types="bun" />
// The Guild tab (#1655): the week in three numbers, and for a player without a
// guild always a way to one.
import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { GuildWeekTotals, NoGuildTab, weekTotals } from "./guild-tab";

const html = (invites: number) =>
	renderToStaticMarkup(<NoGuildTab invites={invites} />);

describe("the Guild tab without a guild", () => {
	test("links to the guilds that take members", () => {
		expect(html(0)).toContain('href="/guilds/discover"');
		expect(html(0)).not.toContain("invite");
	});

	test("shows open invites first", () => {
		expect(html(1)).toContain("See your guild invite<");
		expect(html(3)).toContain("See your 3 guild invites");
		expect(html(3).indexOf('href="/guilds"')).toBeLessThan(
			html(3).indexOf('href="/guilds/discover"')
		);
	});
});

const pick = {
	cap: 400,
	category: "job" as const,
	completed: false,
	contractId: "a",
	contributors: 1,
	description: "",
	goal: 2000,
	medal: null,
	mine: { counted: 400, raw: 650 },
	minimum: 40,
	name: "Hold the line",
	pickedAt: "2026-12-21T00:00:00.000Z",
	pickedBy: null,
	pinned: false,
	progress: 900,
	qualified: 1,
	tasks: [],
	top: [],
};

describe("the week in three numbers", () => {
	test("adds up the picks, with the viewer's part stopped at the cap", () => {
		expect(
			weekTotals({
				contracts: [
					pick,
					{ ...pick, completed: true, mine: null, progress: 2100 },
				],
			})
		).toEqual({ cap: 800, goal: 4000, mine: 400, points: 3000, reached: 1 });
	});

	test("shows nothing before the first pick", () => {
		const week = {
			canManage: false,
			contracts: [],
			picksMax: 3,
			weekEnd: "2026-12-28T00:00:00.000Z",
			weekStart: "2026-12-21T00:00:00.000Z",
		};
		expect(renderToStaticMarkup(<GuildWeekTotals week={week} />)).toBe("");
	});
});
