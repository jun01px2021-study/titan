/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { HERO_START, type HeroPlace, heroAt, heroLoads } from "./hero-slides";

const loaded = (
	place: HeroPlace,
	{ count = 5, held = false, soon = false } = {}
) =>
	Array.from({ length: count }, (_, i) => i).filter((i) =>
		heroLoads(i, place, { count, held, soon })
	);

describe("the pictures on top of a map's page (#1459)", () => {
	test("at first only the one shown loads", () => {
		expect(loaded(HERO_START)).toEqual([0]);
		expect(loaded(HERO_START, { count: 1, held: true, soon: true })).toEqual([
			0,
		]);
	});

	test("the next one loads shortly before its turn, the last one's is the first", () => {
		expect(loaded(HERO_START, { soon: true })).toEqual([0, 1]);
		expect(loaded({ index: 4, left: 3 }, { soon: true })).toEqual([0, 3, 4]);
	});

	test("both neighbours load while the visitor is on the pictures", () => {
		expect(loaded(HERO_START, { held: true })).toEqual([0, 1, 4]);
		expect(loaded(HERO_START, { count: 2, held: true })).toEqual([0, 1]);
	});

	test("the one fading out stays, wherever the next one is", () => {
		const far = heroAt(HERO_START, 3, 5);
		expect(far).toEqual({ index: 3, left: 0 });
		expect(loaded(far)).toEqual([0, 3]);
	});

	test("a move past an end goes round, a move to the same place is none", () => {
		expect(heroAt(HERO_START, -1, 5)).toEqual({ index: 4, left: 0 });
		expect(heroAt({ index: 4, left: 3 }, 5, 5)).toEqual({ index: 0, left: 4 });
		expect(heroAt(HERO_START, 0, 5)).toBe(HERO_START);
	});
});
