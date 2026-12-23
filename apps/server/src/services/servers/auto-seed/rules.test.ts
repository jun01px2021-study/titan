// The pure rules of Auto seed (#1691): which servers are left out, which one
// goes first, when an account may move and how big the extra XP is.
import { describe, expect, test } from "bun:test";
import { AUTO_SEED_DEFAULT_RULES } from "@hype/contracts/auto-seed";

import {
	boostOf,
	boostPercent,
	busyFrom,
	type DecideInput,
	decide,
	parseAutoSeedRules,
	rankServers,
	type SeedServer,
	seedXp,
} from "./rules";

const RULES = AUTO_SEED_DEFAULT_RULES;
const NOW = new Date("2026-12-23T12:00:00Z");
const ago = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000);

const server = (
	id: string,
	overrides: Partial<SeedServer> = {}
): SeedServer => ({
	active: 0,
	free: 24,
	id,
	idle: false,
	kept: 0,
	locked: false,
	name: id,
	region: "HK",
	roundRunning: false,
	seeders: 0,
	slots: 24,
	usual: 0,
	...overrides,
});

const rank = (
	servers: SeedServer[],
	options: Partial<Parameters<typeof rankServers>[1]> = {}
) =>
	rankServers(servers, {
		currentId: null,
		pings: {},
		regions: null,
		rules: RULES,
		...options,
	}).map((s) => s.id);

const ask = (overrides: Partial<DecideInput> = {}) =>
	decide({
		candidates: [server("empty")],
		current: server("busy", { active: 14 }),
		history: { moves: [], reservedUntil: null, targetId: null },
		now: NOW,
		playing: false,
		rules: RULES,
		...overrides,
	});

describe("stored numbers", () => {
	test("none, some and broken ones", () => {
		expect(parseAutoSeedRules(undefined)).toEqual(RULES);
		expect(parseAutoSeedRules({ maxPingMs: 80 })).toEqual({
			...RULES,
			maxPingMs: 80,
		});
		expect(parseAutoSeedRules({ maxPingMs: "fast" })).toEqual(RULES);
	});
});

describe("which server", () => {
	test("full, locked, far, crowded, idle and busy servers are left out", () => {
		expect(
			rank(
				[
					server("full", { free: 0 }),
					server("locked", { locked: true }),
					server("far"),
					server("crowded", { seeders: RULES.maxSeedersPerServer }),
					server("idle", { idle: true }),
					server("busy", { active: 12 }),
					server("here"),
					server("ok"),
				],
				{ currentId: "here", pings: { far: 121, ok: 120 } }
			)
		).toEqual(["ok"]);
	});

	test("someone waiting first, then usually busy, then the lowest ping", () => {
		expect(
			rank(
				[
					server("slow"),
					server("fast"),
					server("unknown"),
					server("usual", { usual: 5 }),
					server("usualMore", { usual: 9 }),
					server("one", { active: 1 }),
					server("eight", { active: 8 }),
				],
				{ pings: { fast: 20, slow: 90 } }
			)
		).toEqual([
			"eight",
			"one",
			"usualMore",
			"usual",
			"fast",
			"slow",
			"unknown",
		]);
	});

	test("the game only offers the player's regions, nearest first", () => {
		expect(
			rank(
				[
					server("eu", { region: "EU" }),
					server("sea", { region: "SEA" }),
					server("hk"),
				],
				{ regions: ["HK", "SEA"] }
			)
		).toEqual(["hk", "sea"]);
	});
});

describe("when to move", () => {
	test("moves from a server that is busy enough", () => {
		expect(ask()).toMatchObject({
			action: "move",
			options: [{ counted: true, server: { id: "empty" } }],
		});
	});

	test("stays while the server needs the player, and when they are back", () => {
		expect(ask({ current: server("quiet", { active: 11 }) })).toMatchObject({
			action: "stay",
			reason: "helping",
		});
		expect(ask({ playing: true })).toMatchObject({ reason: "playing" });
	});

	test("never in a round, never before 20 minutes, two moves an hour", () => {
		expect(
			ask({ current: server("busy", { active: 14, roundRunning: true }) })
		).toMatchObject({ action: "stay", reason: "roundRunning" });
		const history = { reservedUntil: null, targetId: "busy" };
		expect(ask({ history: { ...history, moves: [ago(19)] } })).toMatchObject({
			reason: "minStay",
		});
		expect(ask({ history: { ...history, moves: [ago(20)] } })).toMatchObject({
			action: "move",
		});
		expect(
			ask({ history: { ...history, moves: [ago(50), ago(25)] } })
		).toMatchObject({ reason: "hourlyLimit" });
		expect(
			ask({ history: { ...history, moves: [ago(61), ago(25)] } })
		).toMatchObject({ action: "move" });
	});

	test("asking again while the place is kept is not a second move", () => {
		expect(
			ask({
				candidates: [server("other"), server("empty")],
				history: {
					moves: [ago(1)],
					reservedUntil: new Date(NOW.getTime() + 60_000),
					targetId: "empty",
				},
			})
		).toMatchObject({
			action: "move",
			options: [{ counted: false, server: { id: "empty" } }],
		});
	});

	test("nothing to join, and switched off for everyone", () => {
		expect(ask({ candidates: [] })).toMatchObject({
			action: "stay",
			reason: "noBetterServer",
		});
		expect(ask({ candidates: [], current: null })).toMatchObject({
			action: "none",
			reason: "noServer",
		});
		expect(ask({ rules: { ...RULES, enabled: false } })).toMatchObject({
			action: "none",
			reason: "off",
		});
	});
});

describe("the extra XP", () => {
	test("full on an empty server, less with more players, none from half full", () => {
		const at = (active: number) => boostPercent(server("s", { active }), RULES);
		expect(busyFrom(server("s"), RULES)).toBe(12);
		expect([0, 3, 6, 11, 12, 20].map(at)).toEqual([100, 75, 50, 9, 0, 0]);
		expect(boostPercent(server("s", { idle: true }), RULES)).toBe(0);
		expect(boostPercent(server("s"), { ...RULES, enabled: false })).toBe(0);
	});

	test("stops at the daily limit", () => {
		expect(seedXp(85, 100, 0, RULES)).toBe(85);
		expect(seedXp(85, 50, 0, RULES)).toBe(42);
		expect(seedXp(85, 100, RULES.boostDailyXp - 10, RULES)).toBe(10);
		expect(seedXp(85, 100, RULES.boostDailyXp + 10, RULES)).toBe(0);
		expect(boostOf(server("s"), RULES, RULES.boostDailyXp)).toMatchObject({
			percent: 0,
			xpLeftToday: 0,
		});
	});
});
