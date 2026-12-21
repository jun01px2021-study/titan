import { describe, expect, test } from "bun:test";

import { legendBadgeTier } from "@hype/contracts/legends-badges";

import { legendBadgeGrants, robotHelp } from "./badges";

const A = "76561198000000001";
const B = "76561198000000002";
const C = "76561198000000003";

const players = (count: number, damage = 10) =>
	Array.from({ length: count }, (_, i) => ({
		damage: damage + count - i,
		steamId: `7656119810000${String(i).padStart(4, "0")}`,
	}));

describe("legendBadgeTier", () => {
	test("one defeat with a low place is Bronze", () => {
		expect(legendBadgeTier(1, 40)).toBe(0);
		expect(legendBadgeTier(1, null)).toBe(0);
	});
	test("repeat defeats raise the tier", () => {
		expect(legendBadgeTier(2, 40)).toBe(1);
		expect(legendBadgeTier(3, 40)).toBe(2);
		expect(legendBadgeTier(9, 40)).toBe(2);
	});
	test("a top place raises the tier", () => {
		expect(legendBadgeTier(1, 10)).toBe(1);
		expect(legendBadgeTier(1, 3)).toBe(2);
		expect(legendBadgeTier(1, 1)).toBe(2);
	});
});

describe("legendBadgeGrants", () => {
	test("everyone with damage on a beaten legend gets one badge", () => {
		const grants = legendBadgeGrants([
			{
				beatenAt: new Date("2026-12-20T12:00:00Z"),
				players: [
					{ damage: 500, steamId: A },
					{ damage: 200, steamId: B },
					{ damage: 0, steamId: C },
				],
			},
		]);
		expect(grants.map((g) => g.steamId).sort()).toEqual([A, B]);
		const a = grants.find((g) => g.steamId === A);
		expect(a).toMatchObject({ bestRank: 1, defeats: 1, tier: 2 });
	});

	test("repeat defeats count once each and keep the best place", () => {
		const first = new Date("2026-12-20T12:00:00Z");
		const second = new Date("2027-01-20T12:00:00Z");
		const grants = legendBadgeGrants([
			{ beatenAt: first, players: [...players(20), { damage: 1, steamId: A }] },
			{
				beatenAt: second,
				players: [...players(20), { damage: 2, steamId: A }],
			},
		]);
		const a = grants.find((g) => g.steamId === A);
		expect(a).toMatchObject({ bestRank: 21, defeats: 2, tier: 1 });
		expect(a?.lastBeatenAt).toEqual(second);
		// One grant per player, never two for the same legend.
		expect(new Set(grants.map((g) => g.steamId)).size).toBe(grants.length);
	});

	test("tied damage shares a place", () => {
		const grants = legendBadgeGrants([
			{
				beatenAt: new Date("2026-12-20T12:00:00Z"),
				players: [
					...players(5, 1000),
					{ damage: 100, steamId: A },
					{ damage: 100, steamId: B },
				],
			},
		]);
		expect(grants.find((g) => g.steamId === A)?.bestRank).toBe(6);
		expect(grants.find((g) => g.steamId === B)?.bestRank).toBe(6);
	});

	test("robot kills on game servers earn the badge with no place", () => {
		const at = new Date("2026-12-20T18:00:00Z");
		const grants = legendBadgeGrants(
			[],
			[
				{ kills: 1, lastAt: at, steamId: A },
				{ kills: 4, lastAt: at, steamId: B },
			]
		);
		expect(grants.find((g) => g.steamId === A)).toMatchObject({
			bestRank: null,
			defeats: 1,
			tier: 0,
		});
		expect(grants.find((g) => g.steamId === B)).toMatchObject({
			defeats: 4,
			tier: 2,
		});
	});

	test("a season defeat adds to robot kills and brings its place", () => {
		const robotAt = new Date("2026-12-20T18:00:00Z");
		const beatenAt = new Date("2027-01-10T12:00:00Z");
		const grants = legendBadgeGrants(
			[
				{
					beatenAt,
					players: [...players(12), { damage: 1, steamId: A }],
				},
			],
			[{ kills: 1, lastAt: robotAt, steamId: A }]
		);
		const a = grants.find((g) => g.steamId === A);
		expect(a).toMatchObject({ bestRank: 13, defeats: 2, tier: 1 });
		expect(a?.lastBeatenAt).toEqual(beatenAt);
	});
});

describe("robotHelp", () => {
	const early = new Date("2026-12-19T12:00:00Z");
	const late = new Date("2026-12-20T12:00:00Z");

	test("loot rows and kills landed for the same robots count once", () => {
		const [a] = robotHelp(
			[{ count: 3, lastAt: early, steamId: A }],
			[{ count: 2, lastAt: late, steamId: A }]
		);
		expect(a).toEqual({ kills: 3, lastAt: late, steamId: A });
	});

	test("a killer past the daily loot cap still counts every kill", () => {
		const out = robotHelp(
			[{ count: 3, lastAt: early, steamId: A }],
			[
				{ count: 9, lastAt: early, steamId: A },
				{ count: 1, lastAt: late, steamId: B },
				{ count: 0, lastAt: late, steamId: C },
			]
		);
		expect(out.find((h) => h.steamId === A)?.kills).toBe(9);
		expect(out.find((h) => h.steamId === B)?.kills).toBe(1);
		expect(out.some((h) => h.steamId === C)).toBe(false);
	});
});
