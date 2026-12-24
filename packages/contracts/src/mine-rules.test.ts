import { describe, expect, test } from "bun:test";

import {
	emptyLevels,
	MINE_GRAINS,
	MINE_GRAINS_MAX,
	MINE_HELPER_IDS,
	MINE_HELPERS,
	MINE_IDLE_MS,
	MINE_ROCK_AT,
	MINE_RULES,
	type MineLevels,
	mineAdd,
	mineBarPrice,
	mineBarsFor,
	mineDug,
	mineHitGrains,
	mineHitOre,
	mineHits,
	mineIsFull,
	mineLevelsFor,
	minePrice,
	mineRockStage,
	mineSecondGrains,
} from "./mine-rules";

const T0 = Date.UTC(2026, 11, 2, 10);
const FULL = Object.fromEntries(
	MINE_HELPER_IDS.map((id) => [id, MINE_RULES.levels])
) as MineLevels;

describe("prices", () => {
	test("the first level costs what the list says, every next one more", () => {
		for (const { id, price } of MINE_HELPERS) {
			expect(minePrice(id, 0)).toBe(price * MINE_GRAINS);
			for (let level = 1; level < MINE_RULES.levels; level += 1) {
				expect(minePrice(id, level)).toBeGreaterThan(minePrice(id, level - 1));
			}
			expect(minePrice(id, MINE_RULES.levels)).toBe(0);
		}
	});

	test("ten levels at once cost what ten single levels do", () => {
		let single = 0;
		for (let level = 5; level < 15; level += 1) {
			single += minePrice("dispenser", level);
		}
		expect(minePrice("dispenser", 5, 10)).toBe(single);
		expect(mineLevelsFor("dispenser", 5, single, 10)).toBe(10);
		expect(mineLevelsFor("dispenser", 5, single - 1, 10)).toBe(9);
		// Nothing goes past the top level.
		expect(mineLevelsFor("dispenser", 48, MINE_GRAINS_MAX, 10)).toBe(2);
	});

	test("each bar of a day takes more ore, up to the day's limit", () => {
		expect(mineBarPrice(0)).toBe(MINE_RULES.barOre * MINE_GRAINS);
		expect(mineBarPrice(3, 2)).toBe(mineBarPrice(3) + mineBarPrice(4));
		expect(mineBarsFor(0, mineBarPrice(0, 7))).toBe(7);
		expect(mineBarsFor(0, mineBarPrice(0, 7) - 1)).toBe(6);
		expect(mineBarsFor(0, MINE_GRAINS_MAX)).toBe(MINE_RULES.barsPerDay);
		expect(mineBarsFor(MINE_RULES.barsPerDay, MINE_GRAINS_MAX)).toBe(0);
	});
});

describe("digging", () => {
	test("a new mine digs one ore a hit and nothing by itself", () => {
		expect(mineHitGrains(emptyLevels(), 0)).toBe(MINE_GRAINS);
		expect(mineSecondGrains(emptyLevels(), 0)).toBe(0);
	});

	test("the Pickaxe doubles every ten levels", () => {
		expect([0, 1, 9, 10, 20, 50].map(mineHitOre)).toEqual([
			1, 2, 10, 22, 84, 1632,
		]);
	});

	test("every vein adds exactly 10 %, ten times", () => {
		const levels = { ...emptyLevels(), miniSentry: 1 };
		for (let vein = 0; vein <= MINE_RULES.veins; vein += 1) {
			expect(mineSecondGrains(levels, vein)).toBe(10 + vein);
		}
	});

	test("helpers dig for eight hours and no longer", () => {
		const eight = mineDug(7, T0, T0 + MINE_IDLE_MS);
		expect(eight).toEqual({
			grains: 7 * 8 * 3600,
			seconds: 8 * 3600,
			since: T0 + MINE_IDLE_MS,
			stopped: true,
		});
		expect(mineDug(7, T0, T0 + 30 * MINE_IDLE_MS).grains).toBe(eight.grains);
		expect(mineDug(7, T0, T0 + MINE_IDLE_MS - 1).stopped).toBe(false);
	});

	test("many short looks dig as much as one long one", () => {
		const once = mineDug(13, T0, T0 + 100_700).grains;
		let since = T0;
		let grains = 0;
		for (let now = T0; now <= T0 + 100_700; now += 333) {
			const dug = mineDug(13, since, now);
			grains += dug.grains;
			({ since } = dug);
		}
		grains += mineDug(13, since, T0 + 100_700).grains;
		expect(grains).toBe(once);
	});

	test("a clock that goes back digs nothing and takes nothing", () => {
		expect(mineDug(13, T0, T0 - 5000)).toEqual({
			grains: 0,
			seconds: 0,
			since: T0,
			stopped: false,
		});
	});
});

describe("hits", () => {
	test("ten a second count, however they are sent", () => {
		let used = T0;
		let counted = 0;
		// Two tabs that each send far too many, for ten seconds.
		for (let now = T0; now <= T0 + 10_000; now += 250) {
			for (const sent of [60, 100]) {
				const hits = mineHits(sent, used, now);
				counted += hits.counted;
				({ used } = hits);
			}
		}
		expect(counted).toBe(100);
	});

	test("at most five seconds of hits wait", () => {
		expect(mineHits(100, 0, T0).counted).toBe(MINE_RULES.hitsWaiting);
		expect(mineHits(3, 0, T0).counted).toBe(3);
		// The two that were left still count at once, then the time is used up.
		const first = mineHits(48, 0, T0);
		const second = mineHits(48, first.used, T0);
		expect(second.counted).toBe(2);
		expect(mineHits(48, second.used, T0).counted).toBe(0);
	});
});

describe("the far end of the game", () => {
	const perSecond = mineSecondGrains(FULL, MINE_RULES.veins);
	const perHit = mineHitGrains(FULL, MINE_RULES.veins);

	test("the fastest mine digs whole numbers", () => {
		expect(mineIsFull(FULL)).toBe(true);
		expect(mineIsFull({ ...FULL, pickaxe: 49 })).toBe(false);
		expect(perSecond).toBe(1_704_000);
		expect(perHit).toBe(32_640);
	});

	test("a hundred years at full speed stay exact, checked with BigInt", () => {
		const night = mineDug(perSecond, T0, T0 + MINE_IDLE_MS).grains;
		const bundle = perHit * MINE_RULES.hitsWaiting;
		let grains = 0;
		let exact = 0n;
		for (let visit = 0; visit < 3 * 365 * 100; visit += 1) {
			const next = mineAdd(mineAdd(grains, night), bundle);
			exact += BigInt(night) + BigInt(bundle);
			if (exact > BigInt(MINE_GRAINS_MAX)) {
				exact = BigInt(MINE_GRAINS_MAX);
			}
			grains = next;
		}
		expect(BigInt(grains)).toBe(exact);
		expect(grains).toBe(MINE_GRAINS_MAX);
		expect(Number.isSafeInteger(MINE_GRAINS_MAX + night + bundle)).toBe(true);
	});

	test("every price and every sum of prices is a whole number", () => {
		const whole = (value: number) =>
			expect(Number.isSafeInteger(value)).toBe(true);
		let all = 0;
		for (const id of MINE_HELPER_IDS) {
			for (let level = 0; level < MINE_RULES.levels; level += 1) {
				whole(minePrice(id, level));
			}
			all += minePrice(id, 0, MINE_RULES.levels);
		}
		whole(all);
		expect(all).toBeLessThan(MINE_GRAINS_MAX);
		whole(mineBarPrice(0, MINE_RULES.barsPerDay));
	});

	test("the most expensive step takes exactly its price", () => {
		const price = minePrice("payload", MINE_RULES.levels - 1);
		const left = MINE_GRAINS_MAX - price;
		expect(BigInt(left) + BigInt(price)).toBe(BigInt(MINE_GRAINS_MAX));
	});
});

describe("the rock", () => {
	test("shows more gold the more was dug, in six pictures", () => {
		expect(mineRockStage(0)).toBe(0);
		for (const [index, ore] of MINE_ROCK_AT.entries()) {
			expect(mineRockStage(ore * MINE_GRAINS - 1)).toBe(index);
			expect(mineRockStage(ore * MINE_GRAINS)).toBe(index + 1);
		}
	});

	test("is dug open before the mine is full", () => {
		const all = MINE_HELPER_IDS.reduce(
			(total, id) => total + minePrice(id, 0, MINE_RULES.levels),
			0
		);
		expect(mineRockStage(all)).toBe(MINE_ROCK_AT.length);
	});
});
