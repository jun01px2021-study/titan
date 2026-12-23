// Legend loot (#863): the pure roll, share and cap logic, pinned with a
// seeded generator. No database.
import { describe, expect, test } from "bun:test";

import {
	BASE_LOOT_TABLE,
	defeatCredits,
	legendLootTable,
	lootOdds,
	lootShares,
	luckOf,
	nextCapKey,
	pickRow,
	rollDefeat,
	rollLife,
	seededRng,
} from "./loot-roll";

describe("seededRng", () => {
	test("the same seed replays the same numbers", () => {
		const a = seededRng("boss:player:1");
		const b = seededRng("boss:player:1");
		const c = seededRng("boss:player:2");
		const seqA = [a(), a(), a()];
		expect([b(), b(), b()]).toEqual(seqA);
		expect([c(), c(), c()]).not.toEqual(seqA);
		for (const n of seqA) {
			expect(n).toBeGreaterThanOrEqual(0);
			expect(n).toBeLessThan(1);
		}
	});

	test("is roughly uniform", () => {
		const rng = seededRng("uniform");
		let sum = 0;
		for (let i = 0; i < 10_000; i += 1) {
			sum += rng();
		}
		expect(sum / 10_000).toBeGreaterThan(0.48);
		expect(sum / 10_000).toBeLessThan(0.52);
	});
});

describe("table", () => {
	test("legend I weights sum to 1000", () => {
		const total = BASE_LOOT_TABLE.reduce((s, r) => s + r.weight, 0);
		expect(total).toBe(1000);
		expect(legendLootTable(1)).toEqual([...BASE_LOOT_TABLE]);
	});

	test("later legends drop rarer loot and more currency", () => {
		const one = lootOdds(1, 0);
		const seven = lootOdds(7, 0);
		const rare = (odds: typeof one) =>
			odds.filter((o) => o.row.tier === 4).reduce((s, o) => s + o.chance, 0);
		expect(rare(seven)).toBeGreaterThan(rare(one));
		expect(legendLootTable(7)[0]?.max).toBe(6250);
	});

	test("luck only raises the rarer tiers", () => {
		const plain = lootOdds(1, 0);
		const lucky = lootOdds(1, 1);
		const tier = (odds: typeof plain, t: number) =>
			odds.filter((o) => o.row.tier === t).reduce((s, o) => s + o.chance, 0);
		expect(tier(lucky, 0)).toBeLessThan(tier(plain, 0));
		expect(tier(lucky, 4)).toBeGreaterThan(tier(plain, 4));
		expect(plain.reduce((s, o) => s + o.chance, 0)).toBeCloseTo(1, 9);
	});
});

describe("luckOf", () => {
	test("by rank", () => {
		expect(luckOf(1, 500)).toBe(1);
		expect(luckOf(3, 500)).toBe(0.75);
		expect(luckOf(10, 500)).toBe(0.5);
		expect(luckOf(50, 500)).toBe(0.25);
		expect(luckOf(51, 500)).toBe(0);
		expect(luckOf(11, 20)).toBe(0);
	});
});

describe("lootShares", () => {
	test("drops players under the floor, ranks by damage then SteamID", () => {
		const shares = lootShares(
			[
				{ damage: 999, steamId: "76561198000000001" },
				{ damage: 5000, steamId: "76561198000000003" },
				{ damage: 5000, steamId: "76561198000000002" },
				{ damage: 1000, steamId: "76561198000000004" },
				{ damage: 9000, steamId: "76561198000000005" },
			],
			1000
		);
		expect(shares.map((s) => [s.steamId.slice(-1), s.rank, s.luck])).toEqual([
			["5", 1, 1],
			["2", 2, 0.75],
			["3", 3, 0.75],
			["4", 4, 0.5],
		]);
	});

	test("one share per player (the largest row)", () => {
		const shares = lootShares(
			[
				{ damage: 200, steamId: "76561198000000001" },
				{ damage: 800, steamId: "76561198000000001" },
			],
			150
		);
		expect(shares).toEqual([
			{ damage: 800, luck: 1, rank: 1, steamId: "76561198000000001" },
		]);
	});
});

describe("rolls", () => {
	test("pickRow follows the weights", () => {
		const rng = seededRng("pick");
		const counts = new Map<string, number>();
		const table = legendLootTable(1);
		for (let i = 0; i < 20_000; i += 1) {
			const row = pickRow(table, 0, rng);
			const key = `${row.kind}:${row.quality ?? ""}`;
			counts.set(key, (counts.get(key) ?? 0) + 1);
		}
		// 300 per mille credits, 10 per mille Legendary crates.
		expect((counts.get("credits:") ?? 0) / 20_000).toBeCloseTo(0.3, 1);
		expect((counts.get("crate:Legendary") ?? 0) / 20_000).toBeLessThan(0.02);
	});

	const hitter = (rank: number, damage = 0, finalBlow = false) => ({
		damage,
		finalBlow,
		luck: luckOf(rank, 100),
		rank,
	});

	test("a defeat replays from its seed", () => {
		const first = rollDefeat(3, hitter(1), seededRng("seed-a"));
		expect(rollDefeat(3, hitter(1), seededRng("seed-a"))).toEqual(first);
	});

	test("credits by place, times the legend, the final blow on top", () => {
		expect(defeatCredits(1, hitter(1))).toBe(50_000);
		expect(defeatCredits(4, hitter(1))).toBe(87_500);
		expect(defeatCredits(1, hitter(3))).toBe(30_000);
		expect(defeatCredits(1, hitter(10))).toBe(15_000);
		expect(defeatCredits(1, hitter(11, 1000))).toBe(1000);
		expect(defeatCredits(1, hitter(11, 25_000))).toBe(1500);
		expect(defeatCredits(1, hitter(11, 900_000))).toBe(7500);
		expect(defeatCredits(7, hitter(11, 900_000))).toBe(18_750);
		expect(defeatCredits(7, hitter(1, 0, true))).toBe(135_000);
	});

	test("the crate, the card and the rolls of each place", () => {
		const rng = seededRng("places");
		const places = [
			{ crate: "Legendary", least: 3, rank: 1, rolls: 3 },
			{ crate: "Epic", least: 2, rank: 2, rolls: 2 },
			{ crate: "Rare", least: 0, rank: 4, rolls: 2 },
			{ crate: null, least: 0, rank: 11, rolls: 1 },
		];
		for (let i = 0; i < 300; i += 1) {
			for (const { crate, least, rank, rolls } of places) {
				const [credits, ...rest] = rollDefeat(2, hitter(rank), rng);
				expect(credits?.kind).toBe("credits");
				if (crate) {
					expect(rest.shift()).toMatchObject({ kind: "crate", quality: crate });
				}
				expect(rest.shift()).toEqual({ kind: "card", slot: 2, tier: 1 });
				expect(rest).toHaveLength(rolls);
				expect(rest.some((d) => d.kind === "card")).toBe(false);
				if (rank <= 10) {
					expect(rest.every((d) => d.amount === undefined)).toBe(true);
				}
				if (least > 0) {
					expect(rest[0]?.kind).toBe("item");
					expect(rest[0]?.tier).toBeGreaterThanOrEqual(least);
				}
			}
		}
	});

	test("currency amounts stay inside the row range", () => {
		const rng = seededRng("amounts");
		const table = legendLootTable(4);
		for (let i = 0; i < 2000; i += 1) {
			const [drop] = rollLife(4, 1, rng);
			const row = table.find((r) => r.kind === drop?.kind);
			if (drop?.amount !== undefined && row?.min !== undefined) {
				expect(drop.amount).toBeGreaterThanOrEqual(row.min);
				expect(drop.amount).toBeLessThanOrEqual(row.max ?? 0);
			}
		}
	});
});

describe("nextCapKey", () => {
	test("numbers the drops of a day until the cap", () => {
		expect(nextCapKey("2026-12-19", 0, 3)).toBe("2026-12-19#1");
		expect(nextCapKey("2026-12-19", 2, 3)).toBe("2026-12-19#3");
		expect(nextCapKey("2026-12-19", 3, 3)).toBeNull();
	});
});
