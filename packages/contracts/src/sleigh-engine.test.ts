import { describe, expect, test } from "bun:test";

import { makeSleighCourse, type SleighItem } from "./sleigh-course";
import {
	canThrow,
	landingZ,
	newSleighGame,
	steerSleigh,
	stepSleigh,
	throwLoad,
} from "./sleigh-engine";
import { flyRun } from "./sleigh-pilot";
import { replaySleigh, resultOf, sleighMs } from "./sleigh-replay";
import { comboTimes, POINTS, SLEIGH, SLEIGH_LIMITS } from "./sleigh-rules";
import type { SleighEvent, SleighGame } from "./sleigh-state";

const SEEDS = Array.from({ length: 12 }, (_, i) => (i + 1) * 7919);

/** A game with a route of its own, already flying at the start. */
const gameWith = (...items: SleighItem[]): SleighGame => ({
	...newSleighGame(1),
	items,
	spent: new Uint8Array(items.length),
});

/** Steps until `done`, and answers everything that happened. */
function fly(
	game: SleighGame,
	done: () => boolean,
	each?: () => void
): SleighEvent[] {
	const seen: SleighEvent[] = [];
	for (let i = 0; i < 20_000 && !done(); i += 1) {
		each?.();
		stepSleigh(game);
		seen.push(...game.events);
	}
	return seen;
}

/** Holds a spot and throws `load` when the ring is on the chimney. */
function serve(game: SleighGame, load: "coal" | "present") {
	const [chimney] = game.items as [SleighItem];
	return fly(
		game,
		() => game.z > chimney.z + 5,
		() => {
			steerSleigh(game, chimney.x, 3);
			if (game.thrown === 0 && landingZ(game) >= chimney.z) {
				throwLoad(game, load);
			}
		}
	);
}

const landed = (events: SleighEvent[]) =>
	events.find((event) => event.kind === "land");

describe("the route", () => {
	test("a seed always makes the same one, nearest first", () => {
		for (const seed of SEEDS) {
			const course = makeSleighCourse(seed);
			expect(makeSleighCourse(seed)).toEqual(course);
			expect(course.every((item, i) => item.z >= (course[i - 1]?.z ?? 0))).toBe(
				true
			);
			for (const { x } of course) {
				expect(Math.abs(x)).toBeLessThanOrEqual(SLEIGH.reach.side + 2.5);
			}
		}
		expect(makeSleighCourse(1)).not.toEqual(makeSleighCourse(2));
	});

	test("it starts calm and has everything on it", () => {
		const hazards = new Set(["stack", "thief", "tower", "turret"]);
		for (const seed of SEEDS) {
			const course = makeSleighCourse(seed);
			expect(course.find(({ kind }) => hazards.has(kind))?.z).toBeGreaterThan(
				200
			);
			const kinds = new Set(course.map(({ kind }) => kind));
			expect(kinds.size).toBe(11);
		}
	});
});

describe("delivering", () => {
	const chimney: SleighItem = { kind: "chimney", x: 2, y: 0, z: 70 };
	const naughty: SleighItem = { kind: "naughty", x: 2, y: 0, z: 70 };

	test("a present down the middle is perfect", () => {
		const game = gameWith(chimney);
		expect(landed(serve(game, "present"))).toMatchObject({
			grade: "perfect",
			points: POINTS.perfect,
		});
		expect(game).toMatchObject({ delivered: 1, perfect: 1, presents: 9 });
	});

	test("a naughty house wants coal, and coal costs no present", () => {
		const game = gameWith(naughty);
		expect(landed(serve(game, "coal"))).toMatchObject({
			points: POINTS.coalPerfect,
		});
		expect(game.presents).toBe(SLEIGH.presents.first);
	});

	test("the wrong thing and a throw beside it break the combo", () => {
		const wrong = gameWith(naughty);
		wrong.streak = 6;
		expect(landed(serve(wrong, "present"))).toMatchObject({
			grade: "wrong",
			points: 0,
		});
		expect(wrong.streak).toBe(0);
		const miss = gameWith({ ...chimney, z: 400 });
		miss.streak = 6;
		throwLoad(miss, "present");
		expect(landed(fly(miss, () => miss.tick > 60))).toMatchObject({
			grade: "miss",
		});
		expect(miss.streak).toBe(0);
	});

	test("nothing goes out without presents or too soon after a throw", () => {
		const game = gameWith(chimney);
		expect(throwLoad(game, "present")).toBe(true);
		expect(canThrow(game, "present")).toBe(false);
		fly(game, () => game.tick >= SLEIGH.throwTicks);
		expect(canThrow(game, "present")).toBe(true);
		game.presents = 0;
		expect(canThrow(game, "present")).toBe(false);
		expect(canThrow(game, "coal")).toBe(true);
	});

	test("a row of hits is worth up to five times as much", () => {
		expect([0, 3, 4, 10, 18, 28, 90].map(comboTimes)).toEqual([
			1, 1, 2, 3, 4, 5, 5,
		]);
	});
});

describe("dangers", () => {
	const tower = (z: number): SleighItem => ({ kind: "tower", x: 0, y: 0, z });

	test("three hits end the run, with a breather after each", () => {
		const game = gameWith(tower(30), tower(36), tower(100), tower(170));
		const events = fly(game, () => game.phase === "over");
		// The second tower stands inside the breather of the first.
		expect(events.filter(({ kind }) => kind === "hurt")).toHaveLength(3);
		expect(game).toMatchObject({ finished: false, hearts: 0 });
		expect(events.at(-1)).toEqual({ kind: "lost" });
	});

	test("a chimney stack is flown over, a shield takes one hit", () => {
		const stack: SleighItem = { kind: "stack", x: 0, y: 0, z: 40 };
		const high = gameWith(stack);
		steerSleigh(high, 0, 6);
		fly(high, () => high.z > 50);
		expect(high.hearts).toBe(3);
		const low = gameWith(stack);
		low.shield = true;
		fly(low, () => low.z > 50);
		expect(low).toMatchObject({ hearts: 3, shield: false });
	});

	test("a rocket flies at the spot where the sleigh was", () => {
		const turret: SleighItem = { kind: "turret", x: 5, y: 0, z: 70 };
		const still = gameWith(turret);
		fly(still, () => still.z > 90);
		expect(still.hearts).toBe(2);
		const moved = gameWith(turret);
		const events = fly(
			moved,
			() => moved.z > 90,
			() => steerSleigh(moved, moved.rockets.length > 0 ? -6 : 0, 3.5)
		);
		expect(events.some(({ kind }) => kind === "burst")).toBe(true);
		expect(moved.hearts).toBe(3);
	});

	test("a thief takes presents, and is rammed with a boost", () => {
		const thief: SleighItem = { kind: "thief", x: 1, y: 3.5, z: 50 };
		const robbed = gameWith(thief);
		fly(robbed, () => robbed.z > 60);
		expect(robbed).toMatchObject({ hearts: 3, presents: 7 });
		const fast = gameWith(thief);
		fly(
			fast,
			() => fast.z > 60,
			() => {
				fast.boost = 100;
			}
		);
		expect(fast).toMatchObject({ presents: 10, score: POINTS.ram });
	});
});

describe("a whole run", () => {
	test("about two minutes, and the presents left count at the tree", () => {
		const done = SEEDS.map((seed) => flyRun(seed).game).filter(
			({ finished }) => finished
		);
		expect(done.length).toBeGreaterThan(SEEDS.length / 2);
		for (const game of done) {
			expect(sleighMs(game.tick)).toBeGreaterThan(90_000);
			expect(sleighMs(game.tick)).toBeLessThan(135_000);
			expect(game.events.at(-1)).toMatchObject({
				hearts: game.hearts,
				kind: "tree",
				presents: game.presents,
			});
		}
	});

	test("the replay of its moves says the same", () => {
		for (const seed of SEEDS) {
			const { game, moves } = flyRun(seed);
			expect(replaySleigh(seed, moves)).toEqual({
				ok: true,
				ticks: game.tick,
				...resultOf(game),
			});
		}
	});

	test("the most careful pilot stays inside the limits", () => {
		const { moves } = flyRun(7919);
		expect(moves.steers.length / 3).toBeLessThan(SLEIGH_LIMITS.maxSteers);
		expect(moves.throws.length / 2).toBeLessThan(SLEIGH_LIMITS.maxThrows);
		expect(moves.ticks).toBeLessThan(SLEIGH_LIMITS.maxTicks);
	});
});

describe("moves the replay refuses", () => {
	const none = { steers: [], throws: [], ticks: 100 };

	test("broken, out of order, past the end and too long", () => {
		const refused = (moves: Partial<typeof none> | object) =>
			replaySleigh(1, { ...none, ...moves });
		expect(refused({ steers: [1, 2] })).toMatchObject({ reason: "bad-move" });
		expect(refused({ throws: [5, 0, 5, 0] })).toMatchObject({
			reason: "out-of-order",
		});
		expect(refused({ throws: [100, 0] })).toMatchObject({
			reason: "out-of-order",
		});
		expect(refused({ ticks: SLEIGH_LIMITS.maxTicks + 1 })).toMatchObject({
			reason: "too-long",
		});
	});

	test("steering off the street stays inside it", () => {
		const steers = [0, 99_999, -99_999];
		expect(replaySleigh(1, { ...none, steers })).toEqual(
			replaySleigh(1, { ...none, steers: [0, 800, 160] })
		);
	});
});
