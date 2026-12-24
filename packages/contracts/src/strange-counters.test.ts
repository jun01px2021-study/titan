import { describe, expect, test } from "bun:test";

import { STRANGE_RANKS } from "./strange";
import {
	counterName,
	counterRank,
	counterRanks,
	isKillCounter,
	KILLS,
	nextCounterRank,
	OWN_COUNTERS,
	strangeCounters,
	strangeItemParts,
} from "./strange-counters";
import { ROBOTS_DESTROYED, strangePart } from "./strange-parts";

const ITEMS = {
	eyelander: { defindex: 132, slot: "melee" },
	hat: { defindex: 378, slot: "cosmetic" },
	mediGun: { defindex: 211, slot: "secondary" },
	rocketLauncher: { defindex: 205, slot: "primary" },
	sapper: { defindex: 736, slot: "building" },
	taunt: { defindex: 167, slot: "taunt" },
	watch: { defindex: 212, slot: "pda2" },
	wrench: { defindex: 197, slot: "melee" },
};

describe("what a Strange item counts", () => {
	test("by item, the main counter first", () => {
		expect(strangeCounters(ITEMS.rocketLauncher)).toEqual([KILLS]);
		expect(strangeCounters(ITEMS.mediGun)).toEqual([1, 2]);
		expect(strangeCounters(ITEMS.sapper)).toEqual([24]);
		expect(strangeCounters(ITEMS.watch)).toEqual([58]);
		expect(strangeCounters(ITEMS.wrench)).toEqual([3, KILLS]);
		expect(strangeCounters(ITEMS.hat)).toEqual([64]);
		expect(strangeCounters(ITEMS.taunt)).toEqual([]);
	});

	test("in TF2's words", () => {
		expect(counterName(24)).toBe("Buildings Sapped");
		expect(counterName(KILLS)).toBe("Kills");
		expect(counterName(8)).toBeUndefined();
	});

	test("heads and humiliations are kills, the others have their own count", () => {
		expect([KILLS, 6, 7, 26].every(isKillCounter)).toBe(true);
		expect(OWN_COUNTERS.some(isKillCounter)).toBe(false);
		// A count belongs to one of the two, never to both.
		expect(OWN_COUNTERS.filter(strangePart)).toEqual([]);
	});

	test("only a weapon that kills counts robots before its owner picks parts", () => {
		expect(strangeItemParts(ITEMS.eyelander)).toEqual([ROBOTS_DESTROYED]);
		expect(strangeItemParts(ITEMS.wrench)).toEqual([ROBOTS_DESTROYED]);
		expect(strangeItemParts(ITEMS.mediGun)).toEqual([]);
		expect(strangeItemParts({ ...ITEMS.mediGun, parts: [84] })).toEqual([84]);
		expect(strangeItemParts({ ...ITEMS.eyelander, parts: [] })).toEqual([]);
	});
});

describe("ranks", () => {
	test("each counter has 21, from 0 up", () => {
		for (const type of [KILLS, ...OWN_COUNTERS, 6, 7, 26]) {
			const steps = counterRanks(type).map((rank) => rank.from);
			expect(steps.length).toBe(21);
			expect(steps[0]).toBe(0);
			expect(new Set(steps).size).toBe(21);
			expect(steps).toEqual(steps.toSorted((a, b) => a - b));
		}
	});

	test("TF2's own steps and names", () => {
		expect(counterRanks(1)).toEqual(STRANGE_RANKS);
		expect(counterRank(KILLS, 1000)).toBe("Face-Melting");
		expect(counterRank(24, 2)).toBe("Strange");
		expect(counterRank(24, 450)).toBe("Nullity-Inducing");
		expect(counterRank(58, 1337)).toBe("Somewhat Inducting");
		expect(counterRank(64, 15)).toBe("Ragged");
		expect(counterRank(5, 850)).toBe("Hale's Own");
		expect(nextCounterRank(24, 0)).toEqual({ from: 3, name: "Unremarkable" });
		expect(nextCounterRank(64, 15_000)).toBeNull();
	});
});
