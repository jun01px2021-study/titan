/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import {
	banBoardHref,
	banBoardPageHref,
	banBoardQuery,
	banBoardView,
	banDurationLabel,
	banHasEnded,
	banNoun,
	banWhereLabel,
	endedWithSourceBans,
	playerBansHref,
} from "./ban-board";

const STEAM_ID = "76561198000000001";

describe("banBoardView", () => {
	test("the plain board without params", () => {
		expect(banBoardView({})).toEqual({
			page: 1,
			q: "",
			status: "all",
			steamId: "",
			type: "all",
		});
	});

	test("reads type, status, search, player and page", () => {
		expect(
			banBoardView({
				page: "3",
				q: "  scout  ",
				status: "lifted",
				steamId: STEAM_ID,
				type: "gag",
			})
		).toEqual({
			page: 3,
			q: "scout",
			status: "lifted",
			steamId: STEAM_ID,
			type: "gag",
		});
	});

	test("an edited link falls back instead of breaking", () => {
		expect(
			banBoardView({
				page: "-4",
				status: "nope",
				steamId: "STEAM_0:1:123",
				type: "kick",
			})
		).toEqual({ page: 1, q: "", status: "all", steamId: "", type: "all" });
		expect(banBoardView({ page: "abc" }).page).toBe(1);
		expect(banBoardView({ page: "99999999" }).page).toBe(10_000);
		expect(banBoardView({ q: "x".repeat(100) }).q).toHaveLength(64);
		expect(banBoardView({ status: ["expired", "active"] }).status).toBe(
			"expired"
		);
	});
});

describe("board links and API query", () => {
	test("defaults stay out of the address", () => {
		expect(banBoardHref()).toBe("/bans");
		expect(banBoardHref({ q: "", status: "all", type: "all" })).toBe("/bans");
		expect<string>(banBoardHref({ q: "pyro", status: "active" })).toBe(
			"/bans?q=pyro&status=active"
		);
		expect<string>(playerBansHref(STEAM_ID)).toBe(`/bans?steamId=${STEAM_ID}`);
	});

	test("a filter link starts on the first page", () => {
		expect<string>(banBoardHref({ page: 4, status: "expired" })).toBe(
			"/bans?status=expired"
		);
	});

	test("a page link keeps the search and the filters", () => {
		const view = banBoardView({ q: "pyro", status: "expired", type: "mute" });
		expect<string>(banBoardPageHref(view, 2)).toBe(
			"/bans?page=2&q=pyro&status=expired&type=mute"
		);
		expect<string>(banBoardPageHref(view, 1)).toBe(
			"/bans?q=pyro&status=expired&type=mute"
		);
	});

	test("the API query keeps page, limit and type, drops the other defaults", () => {
		expect<Record<string, unknown>>(
			banBoardQuery({
				page: 2,
				q: "",
				status: "all",
				steamId: STEAM_ID,
				type: "all",
			})
		).toEqual({
			limit: 25,
			page: 2,
			q: undefined,
			status: undefined,
			steamId: STEAM_ID,
			type: "all",
		});
	});
});

describe("banDurationLabel", () => {
	const from = "2026-01-01T00:00:00.000Z";
	const after = (ms: number) => ({
		createdAt: from,
		expiresAt: new Date(Date.parse(from) + ms).toISOString(),
		permanent: false,
	});
	const MINUTE = 60_000;
	const HOUR = 60 * MINUTE;
	const DAY = 24 * HOUR;

	test("a permanent ban has no length", () => {
		expect(
			banDurationLabel({ createdAt: from, expiresAt: null, permanent: true })
		).toBeNull();
	});

	test("picks the unit that reads best", () => {
		expect(banDurationLabel(after(MINUTE))).toBe("1 minute");
		expect(banDurationLabel(after(30 * MINUTE))).toBe("30 minutes");
		expect(banDurationLabel(after(HOUR))).toBe("1 hour");
		expect(banDurationLabel(after(12 * HOUR))).toBe("12 hours");
		expect(banDurationLabel(after(7 * DAY))).toBe("7 days");
		expect(banDurationLabel(after(30 * DAY))).toBe("30 days");
		expect(banDurationLabel(after(28 * DAY))).toBe("4 weeks");
		expect(banDurationLabel(after(365 * DAY))).toBe("1 year");
		expect(banDurationLabel(after(400 * DAY))).toBe("400 days");
	});

	test("broken dates give no length", () => {
		expect(banDurationLabel(after(-DAY))).toBeNull();
		expect(
			banDurationLabel({
				createdAt: "not a date",
				expiresAt: from,
				permanent: false,
			})
		).toBeNull();
	});
});

describe("banHasEnded and banWhereLabel", () => {
	test("ended once the end lies in the past", () => {
		const now = Date.parse("2026-06-01T00:00:00.000Z");
		expect(banHasEnded({ expiresAt: "2026-05-01T00:00:00.000Z" }, now)).toBe(
			true
		);
		expect(banHasEnded({ expiresAt: "2026-07-01T00:00:00.000Z" }, now)).toBe(
			false
		);
		expect(banHasEnded({ expiresAt: null }, now)).toBe(false);
	});

	test("an old mute with time left or no end ended with SourceBans", () => {
		const now = Date.parse("2026-06-01T00:00:00.000Z");
		const mute = { expiresAt: null, status: "expired", type: "mute" } as const;
		expect(endedWithSourceBans(mute, now)).toBe(true);
		expect(
			endedWithSourceBans(
				{ ...mute, expiresAt: "2026-05-01T00:00:00.000Z" },
				now
			)
		).toBe(false);
		expect(endedWithSourceBans({ ...mute, status: "lifted" }, now)).toBe(false);
		expect(endedWithSourceBans({ ...mute, type: "ban" }, now)).toBe(false);
	});

	test("the list is named after its type", () => {
		expect(banNoun("gag")).toEqual(["gag", "gags"]);
		expect(banNoun("all")[1]).toBe("entries");
	});

	test("all servers, or the ones the ban names", () => {
		expect(banWhereLabel({ allServers: true, servers: [] })).toBe(
			"All servers"
		);
		expect(
			banWhereLabel({ allServers: false, servers: ["Server #12", "Mode mvm"] })
		).toBe("Server #12, Mode mvm");
	});
});
