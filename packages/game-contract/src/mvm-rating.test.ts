// The MvM rating rules (#1483): stars from recorded clears, small steps, TF2's
// credit limits and the XP shares.
import { describe, expect, it } from "bun:test";

import {
	clearedStarTimes,
	isMvmAfk,
	MVM_RATING,
	type MvmStarTimes,
	MvmStarTimesBody,
	mvmBonusShare,
	mvmCreditGrade,
	mvmStars,
	stepStarTimes,
} from "./index";

/** 100, 200 … `n` × 100 seconds. */
const clears = (n: number) =>
	Array.from({ length: n }, (_, i) => (i + 1) * 100);

describe("being AFK (#1985)", () => {
	it("costs a player a wave or run after more than half of it", () => {
		expect(isMvmAfk({ afkSec: 51, aliveSec: 100 })).toBe(true);
		expect(isMvmAfk({ afkSec: 50, aliveSec: 100 })).toBe(false);
	});

	it("is not known from a plugin that does not count it", () => {
		expect(isMvmAfk({})).toBe(false);
		expect(isMvmAfk({ afkSec: 0, aliveSec: 0 })).toBe(false);
	});
});

describe("star times from recorded clears", () => {
	it("give 5, 4, 3 and 2 stars to the fastest 40, 60, 80 and 95%", () => {
		const times = clearedStarTimes(clears(20)) as MvmStarTimes;
		expect(times).toEqual([800, 1200, 1600, 1900]);
		const stars = clears(20).map((s) => mvmStars(s, times));
		expect(stars.filter((s) => s === 5)).toHaveLength(8);
		expect(stars.filter((s) => s === 4)).toHaveLength(4);
		expect(stars.filter((s) => s === 3)).toHaveLength(4);
		expect(stars.filter((s) => s === 2)).toHaveLength(3);
		expect(stars.filter((s) => s === 1)).toHaveLength(1);
	});

	it("do not depend on the order of the clears", () => {
		expect(clearedStarTimes(clears(20).reverse())).toEqual(
			clearedStarTimes(clears(20))
		);
	});

	it("are whole seconds, also from clears in milliseconds", () => {
		expect(clearedStarTimes([700.001])).toEqual([701, 701, 701, 701]);
	});

	it("need a clear", () => {
		expect(clearedStarTimes([])).toBeNull();
		expect(clearedStarTimes([700])).toEqual([700, 700, 700, 700]);
		expect(clearedStarTimes(clears(MVM_RATING.clearsNeeded))).toEqual([
			400, 600, 800, 1000,
		]);
	});
});

describe("stars", () => {
	const times: MvmStarTimes = [100, 200, 300, 400];

	it("count the star time itself, and any clear gets one", () => {
		expect(mvmStars(100, times)).toBe(5);
		expect(mvmStars(101, times)).toBe(4);
		expect(mvmStars(200, times)).toBe(4);
		expect(mvmStars(300, times)).toBe(3);
		expect(mvmStars(400, times)).toBe(2);
		expect(mvmStars(401, times)).toBe(1);
		expect(mvmStars(43_200, times)).toBe(1);
	});
});

describe("the daily change", () => {
	it("gets stricter by at most 5% and easier at once", () => {
		expect(
			stepStarTimes([1000, 1200, 1400, 1600], [500, 1190, 1400, 2000])
		).toEqual([950, 1190, 1400, 2000]);
	});

	it("reaches the target in the end and stays there", () => {
		let times: MvmStarTimes = [1000, 1200, 1400, 1600];
		const target: MvmStarTimes = [500, 600, 700, 800];
		for (let day = 0; day < 30; day += 1) {
			times = stepStarTimes(times, target);
		}
		expect(times).toEqual(target);
	});
});

describe("credit grade", () => {
	it("uses TF2's limits", () => {
		expect(mvmCreditGrade(1000, 1000)).toBe("A+");
		expect(mvmCreditGrade(999, 1000)).toBe("A");
		expect(mvmCreditGrade(900, 1000)).toBe("A");
		expect(mvmCreditGrade(899, 1000)).toBe("B");
		expect(mvmCreditGrade(800, 1000)).toBe("B");
		expect(mvmCreditGrade(799, 1000)).toBe("C");
		expect(mvmCreditGrade(700, 1000)).toBe("C");
		expect(mvmCreditGrade(699, 1000)).toBe("D");
		expect(mvmCreditGrade(600, 1000)).toBe("D");
		expect(mvmCreditGrade(599, 1000)).toBe("F");
		expect(mvmCreditGrade(0, 1000)).toBe("F");
	});

	it("never counts more than what dropped, and nothing dropped is no grade", () => {
		expect(mvmCreditGrade(5000, 1000)).toBe("A+");
		expect(mvmCreditGrade(0, 0)).toBeNull();
		expect(mvmCreditGrade(500, 0)).toBeNull();
	});
});

describe("XP bonus", () => {
	it("adds the shares of the stars and the grade", () => {
		expect(mvmBonusShare(1, null)).toBe(0);
		expect(mvmBonusShare(1, "C")).toBe(0);
		expect(mvmBonusShare(2, "F")).toBeCloseTo(0.1);
		expect(mvmBonusShare(3, "B")).toBeCloseTo(0.25);
		expect(mvmBonusShare(4, "A")).toBeCloseTo(0.5);
		expect(mvmBonusShare(5, "A+")).toBeCloseTo(0.75);
	});

	it("is that of the grade alone without star times", () => {
		expect(mvmBonusShare(null, "A+")).toBeCloseTo(0.25);
		expect(mvmBonusShare(null, null)).toBe(0);
	});
});

describe("POST /mvm/star-times body", () => {
	it("names the mission as the events do", () => {
		expect(
			MvmStarTimesBody.parse({
				map: "workshop/mvm_test.ugc123",
				popfile: "population/mvm_test_expert.pop",
				teamSize: 6,
			})
		).toEqual({
			extendedUpgrades: false,
			map: "mvm_test",
			mods: [],
			players: [],
			popfile: "mvm_test_expert",
			teamSize: 6,
			x1000: false,
		});
	});
});
