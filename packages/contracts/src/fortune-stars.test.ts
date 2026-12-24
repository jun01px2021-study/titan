// Fort Fortune's stars: what earns one, the limits of a day, that nothing
// takes one away, and that a spin pays no more since attacks come up more
// often (#1921).
import { describe, expect, test } from "bun:test";

import {
	type FortuneBoardCore,
	fortuneBoardState,
	fortuneBuild,
	fortuneNewBoard,
	fortuneRepair,
	fortuneSpendBet,
} from "./fortune-board";
import {
	FORTUNE_BETS,
	FORTUNE_LAST_MAP,
	FORTUNE_RULES,
} from "./fortune-catalog";
import { fortuneStrike } from "./fortune-combat";
import { fortuneOdds } from "./fortune-rules";
import {
	fortuneAttackStar,
	fortuneCountSpins,
	fortuneStars,
} from "./fortune-stars";

const T0 = Date.UTC(2026, 11, 9, 10, 0, 0);
const DAY = 86_400_000;
const R = FORTUNE_RULES;

const board = (over: Partial<FortuneBoardCore> = {}): FortuneBoardCore => ({
	...fortuneNewBoard(T0),
	...over,
});
const stages = (...list: number[]) =>
	list.map((stage) => ({ damaged: false, stage }));

describe("the total", () => {
	test("finished maps, the stages of this one, and what was earned besides", () => {
		const landmarks = stages(3, 2, 0, 0, 0);
		expect(
			fortuneStars({ landmarks, mapIndex: 2, mapsDone: 2, starsEarned: 7 })
		).toBe(52);
		// A board from before stars could be earned: its finished maps count too.
		expect(fortuneStars({ landmarks, mapIndex: 2, mapsDone: 2 })).toBe(45);
	});

	test("an attack never takes a star, and the lost stage gives none again", () => {
		let core = board({ coins: 99_999, landmarks: stages(2, 1, 0, 0, 0) });
		const before = fortuneStars(core);
		for (let hit = 0; hit < 3; hit += 1) {
			const { landmarks } = fortuneStrike(core, 0);
			core = { ...core, landmarks };
			expect(fortuneStars(core)).toBe(before);
		}
		expect(core.landmarks[0]?.stage).toBe(0);
		({ core } = fortuneBuild(core, 0));
		({ core } = fortuneBuild(core, 0));
		expect(core.landmarks[0]?.stage).toBe(2);
		expect(fortuneStars(core)).toBe(before);
		expect(fortuneStars(fortuneBuild(core, 0).core)).toBe(before + 1);
	});

	test("a repair changes no stars", () => {
		const core = board({
			coins: 99_999,
			landmarks: [{ best: 3, damaged: true, stage: 1 }, ...stages(0, 0, 0, 0)],
		});
		const { core: repaired } = fortuneRepair(core, 0);
		expect(repaired.landmarks[0]).toEqual({
			best: 3,
			damaged: false,
			stage: 1,
		});
		expect(fortuneStars(repaired)).toBe(fortuneStars(core));
	});
});

describe("a finished map", () => {
	test("gives its stars the first time only, and none are lost by moving on", () => {
		const almost = board({ coins: 99_999, landmarks: stages(3, 3, 3, 3, 2) });
		const { core, starsEarned } = fortuneBuild(almost, 4);
		expect(core.mapIndex).toBe(1);
		expect(starsEarned).toBe(R.mapFinishStars);
		expect(fortuneStars(core)).toBe(
			fortuneStars(almost) + 1 + R.mapFinishStars
		);
		const again = fortuneRepair(
			board({
				coins: 99_999,
				landmarks: [{ damaged: true, stage: 3 }, ...stages(3, 3, 3, 3)],
				mapIndex: FORTUNE_LAST_MAP,
				mapsDone: FORTUNE_LAST_MAP + 1,
			}),
			0
		);
		expect(again.finishedMapIndex).toBe(FORTUNE_LAST_MAP);
		expect(again.starsEarned).toBe(0);
	});
});

describe("the daily goal", () => {
	test("one full tank reaches it, whatever the bet", () => {
		expect(R.dailyGoalSpins).toBeLessThanOrEqual(R.regenCap);
		for (const bet of FORTUNE_BETS) {
			let core = board();
			for (let used = 0; used + bet <= R.regenCap; used += bet) {
				core = fortuneSpendBet(core, bet, T0);
			}
			expect([bet, core.starsEarned]).toEqual([bet, R.dailyGoalStars]);
		}
	});

	test("pays on the spin that reaches it, once per UTC day", () => {
		const almost = fortuneCountSpins(board(), R.dailyGoalSpins - 1, T0);
		expect(almost.starsEarned).toBe(0);
		expect(fortuneBoardState(almost, T0).goal).toEqual({
			done: false,
			spins: R.dailyGoalSpins - 1,
			stars: R.dailyGoalStars,
			target: R.dailyGoalSpins,
		});
		const done = fortuneCountSpins(almost, 5, T0);
		expect(done.starsEarned).toBe(R.dailyGoalStars);
		const { goal, stars } = fortuneBoardState(done, T0);
		expect(goal).toMatchObject({ done: true, spins: R.dailyGoalSpins });
		expect(stars).toBe(R.dailyGoalStars);
		const more = fortuneCountSpins(done, R.dailyGoalSpins, T0);
		expect(more.starsEarned).toBe(R.dailyGoalStars);
		// The next day starts at 0 again and pays again.
		expect(fortuneBoardState(more, T0 + DAY).goal).toMatchObject({
			done: false,
			spins: 0,
		});
		const next = fortuneCountSpins(more, R.dailyGoalSpins, T0 + DAY);
		expect(next.starsEarned).toBe(2 * R.dailyGoalStars);
	});
});

describe("a landed attack", () => {
	test("gives a star up to the day's limit, and again the next day", () => {
		let core = board();
		for (let i = 0; i < R.attackStarsPerDay + 2; i += 1) {
			core = fortuneAttackStar(core, T0);
		}
		expect(core.starsEarned).toBe(R.attackStarsPerDay);
		expect(fortuneBoardState(core, T0).attackStars).toEqual({
			cap: R.attackStarsPerDay,
			count: R.attackStarsPerDay,
		});
		expect(fortuneBoardState(core, T0 + DAY).attackStars.count).toBe(0);
		expect(fortuneAttackStar(core, T0 + DAY).starsEarned).toBe(
			R.attackStarsPerDay + R.attackStars
		);
	});
});

describe("what a spin pays", () => {
	/**
	 * The odds the game was planned with (#1770, 26 rockets on the strip): what
	 * a spin paid then is the most it may pay now, so maps are not finished
	 * faster and no more XP and credits leave the game.
	 */
	const PLANNED = {
		attack: 0.017_576,
		lineCoins: 53.884_665,
		raid: 0.004_913,
		shield: 0.008,
		spinsBack: 0.025,
	};
	type Rates = Record<"attack" | "lineCoins" | "raid" | "shield", number>;
	/** Coins of one spin at bet 1, for what its attacks, raids and Ubers pay. */
	const coinsPerSpin = (
		odds: Rates,
		pays: { attack: number; raid: number; shield: number }
	) =>
		odds.lineCoins +
		odds.attack * pays.attack +
		odds.raid * pays.raid +
		odds.shield * pays.shield;

	test("an attack comes up at least half as often again", () => {
		expect(fortuneOdds().attack).toBeCloseTo(0.027, 10);
		expect(fortuneOdds().attack).toBeGreaterThanOrEqual(1.5 * PLANNED.attack);
	});

	test("never more coins than planned, however attacks and raids go", () => {
		const odds = fortuneOdds();
		for (const attack of [
			R.attackBlockedCoins,
			R.attackNoTargetCoins,
			R.attackHitCoins,
		]) {
			// A raid takes nothing, pays a line without a target, or the fullest crates.
			for (const raid of [0, R.raidNoTargetCoins, R.raidPotCapCoins]) {
				// An Uber that fits pays no coins.
				for (const shield of [0, R.shieldFullCoins]) {
					const pays = { attack, raid, shield };
					expect(coinsPerSpin(odds, pays)).toBeLessThanOrEqual(
						coinsPerSpin(PLANNED, pays)
					);
				}
			}
		}
	});

	test("no more free spins than planned", () => {
		// Exactly as many: the Sandvich kept its stops.
		expect(fortuneOdds().spinsBack).toBeCloseTo(PLANNED.spinsBack, 10);
	});
});
