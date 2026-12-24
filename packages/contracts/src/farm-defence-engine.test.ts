import { describe, expect, test } from "bun:test";

import { replayDefence, stepDefence } from "./farm-defence-engine";
import {
	cropX,
	type DefenceGame,
	type DefenceMove,
	type DefenceOrder,
	doMove,
	type FieldRobot,
	moveRefusal,
	newDefence,
	waveRobots,
} from "./farm-defence-game";
import {
	acceptDefenceDay,
	cropDamage,
	cropHealth,
	DEFENCE,
	DEFENCE_CROPS,
	DEFENCE_GOALS,
	DEFENCE_LIMITS,
	DEFENCE_ROBOTS,
	DEFENCE_TWISTS,
	type DefenceRobotId,
	defenceDay,
	defenceDayEndsAt,
	defenceDaySeed,
	defenceTwist,
	goalsReached,
	waveBudget,
	waveHealth,
} from "./farm-defence-rules";

const SEED = 20_261_224;
const FREE = defenceTwist(null);
const plant = (
	crop: "cabbage" | "peppers" | "pumpkin" | "squash" | "vine",
	lane: number,
	tile: number
): DefenceMove => ({ act: "plant", crop, lane, tile });

/** A run with scrap to spare, for one rule at a time. */
function rich(): DefenceGame {
	const game = newDefence(SEED, FREE);
	game.scrap = 10_000;
	return game;
}

/** A robot put on the field by hand, in lane 0. */
function robot(game: DefenceGame, kind: DefenceRobotId, x: number): FieldRobot {
	const hp = DEFENCE_ROBOTS[kind].health;
	const added = {
		hp,
		id: game.nextId,
		kind,
		lane: 0,
		maxHp: hp,
		soaked: 0,
		wait: 0,
		x,
	};
	game.nextId += 1;
	game.robots.push(added);
	return added;
}

const steps = (game: DefenceGame, ticks: number) => {
	for (let i = 0; i < ticks; i += 1) {
		stepDefence(game);
	}
};

/** Plays a run with a squash in every lane and more behind them, and keeps
 * the orders the way the browser does. */
function playGuns(seed: number, day: number | null = null) {
	const game = newDefence(seed, defenceTwist(day));
	const orders: DefenceOrder[] = [];
	while (game.phase !== "over") {
		for (let spot = 0; spot < 20; spot += 1) {
			const move = plant("squash", spot % 5, Math.floor(spot / 5));
			const free = !game.crops.some(
				(c) => c.lane === spot % 5 && c.tile === Math.floor(spot / 5)
			);
			if (free && doMove(game, move)) {
				orders.push({ ...move, tick: game.tick } as DefenceOrder);
			}
		}
		stepDefence(game);
	}
	return { game, orders };
}

describe("waves", () => {
	test("the same seed and wave give the same robots, within the budget", () => {
		for (const wave of [1, 5, 12, 30]) {
			const robots = waveRobots(SEED, wave);
			expect(waveRobots(SEED, wave)).toEqual(robots);
			const spent = robots.reduce(
				(sum, r) => sum + DEFENCE_ROBOTS[r.kind].cost,
				0
			);
			expect(spent).toBeLessThanOrEqual(waveBudget(wave));
			expect(robots.length).toBeGreaterThan(0);
			for (const r of robots) {
				expect(DEFENCE_ROBOTS[r.kind].fromWave).toBeLessThanOrEqual(wave);
				expect(r.lane).toBeGreaterThanOrEqual(0);
				expect(r.lane).toBeLessThan(DEFENCE.lanes);
			}
		}
		expect(waveRobots(SEED + 1, 5)).not.toEqual(waveRobots(SEED, 5));
	});

	test("robots get a tenth more health each wave", () => {
		expect([1, 2, 3, 4].map(waveHealth)).toEqual([100, 110, 121, 133]);
	});

	test("a break comes first, and the player can cut it short", () => {
		const game = newDefence(SEED, FREE);
		steps(game, DEFENCE.breakTicks);
		expect(game.phase).toBe("break");
		stepDefence(game);
		expect(game.phase).toBe("wave");
		expect(doMove(game, { act: "ready" })).toBe(false);

		const quick = newDefence(SEED, FREE);
		expect(doMove(quick, { act: "ready" })).toBe(true);
		stepDefence(quick);
		expect(quick.phase).toBe("wave");
	});
});

describe("moves", () => {
	test("planting costs scrap, planting again raises the level up to 3", () => {
		const game = rich();
		const { price } = DEFENCE_CROPS.squash;
		for (const level of [1, 2, 3]) {
			expect(doMove(game, plant("squash", 0, 0))).toBe(true);
			expect(game.crops).toHaveLength(1);
			expect(game.crops[0]?.level).toBe(level);
			expect(game.crops[0]?.hp).toBe(cropHealth("squash", level));
			expect(game.scrap).toBe(10_000 - price * level);
		}
		expect(moveRefusal(game, plant("squash", 0, 0))).toBe("best");
		expect(cropDamage("squash", 3)).toBeGreaterThan(cropDamage("squash", 1));
	});

	test("digging gives half back; every other move is refused with nothing changed", () => {
		const game = rich();
		doMove(game, plant("peppers", 2, 3));
		expect(moveRefusal(game, plant("squash", 2, 3))).toBe("busy");
		expect(moveRefusal(game, plant("squash", 5, 0))).toBe("field");
		expect(moveRefusal(game, plant("squash", 0, 8))).toBe("field");
		expect(moveRefusal(game, { act: "dig", lane: 0, tile: 0 })).toBe("empty");
		expect(doMove(game, { act: "dig", lane: 2, tile: 3 })).toBe(true);
		expect(game.crops).toHaveLength(0);
		expect(game.scrap).toBe(10_000 - DEFENCE_CROPS.peppers.price / 2);
		game.scrap = DEFENCE_CROPS.squash.price - 1;
		expect(doMove(game, plant("squash", 0, 0))).toBe(false);
		expect(game.scrap).toBe(DEFENCE_CROPS.squash.price - 1);
	});

	test("a crop the day's twist takes off sale cannot be planted", () => {
		const twist = DEFENCE_TWISTS.find((t) => t.ban === "pumpkin");
		if (!twist) {
			throw new Error("no such twist");
		}
		const game = newDefence(SEED, twist);
		expect(moveRefusal(game, plant("pumpkin", 0, 0))).toBe("banned");
	});
});

describe("crops", () => {
	test("a squash shoots the first robot of its lane only", () => {
		const game = rich();
		doMove(game, plant("squash", 0, 0));
		const first = robot(game, "soldier", 4000);
		const second = robot(game, "soldier", 6000);
		stepDefence(game);
		expect(first.hp).toBe(first.maxHp - cropDamage("squash", 1));
		expect(second.hp).toBe(second.maxHp);
	});

	test("peppers hit the robots around the target too", () => {
		const game = rich();
		doMove(game, plant("peppers", 0, 0));
		const hit = [robot(game, "heavy", 4000), robot(game, "heavy", 4800)];
		const far = robot(game, "heavy", 5500);
		stepDefence(game);
		for (const r of hit) {
			expect(r.hp).toBe(r.maxHp - cropDamage("peppers", 1));
		}
		expect(far.hp).toBe(far.maxHp);
	});

	test("Jarate slows a robot and makes it take more", () => {
		const game = rich();
		doMove(game, plant("cabbage", 0, 0));
		const r = robot(game, "scout", 4000);
		stepDefence(game);
		expect(r.soaked).toBeGreaterThan(0);
		expect(4000 - r.x).toBeLessThan(DEFENCE_ROBOTS.scout.speed);
		doMove(game, plant("squash", 0, 1));
		const before = r.hp;
		stepDefence(game);
		expect(before - r.hp).toBe(
			Math.floor((cropDamage("squash", 1) * DEFENCE.soakDamage) / 100)
		);
	});

	test("a vine holds the robot on it and wears itself out", () => {
		const game = rich();
		doMove(game, plant("vine", 0, 3));
		const r = robot(game, "giant", cropX(3) + 400);
		steps(game, 20);
		expect(r.hp).toBeLessThan(r.maxHp);
		expect(game.crops[0]?.hp).toBe(cropHealth("vine", 1) - (r.maxHp - r.hp));
		expect(cropX(3) + 400 - r.x).toBeLessThan(
			(20 * DEFENCE_ROBOTS.giant.speed) / 3
		);
	});

	test("a broken pumpkin blows up on the robots at it", () => {
		const game = rich();
		doMove(game, plant("pumpkin", 0, 3));
		const [crop] = game.crops;
		if (!crop) {
			throw new Error("not planted");
		}
		crop.hp = 1;
		const r = robot(game, "heavy", cropX(3) + 800);
		stepDefence(game);
		expect(game.crops).toHaveLength(0);
		expect(r.hp).toBe(r.maxHp - cropDamage("pumpkin", 1));
		expect(game.effects.some((e) => e.kind === "blast")).toBe(true);
	});
});

describe("robots", () => {
	test("one that reaches the barn costs it health, and the run ends at 0", () => {
		const game = rich();
		robot(game, "giant", 10);
		stepDefence(game);
		expect(game.barn).toBe(DEFENCE.barn - DEFENCE_ROBOTS.giant.barn);
		expect(game.robots).toHaveLength(0);
		robot(game, "giant", 10);
		stepDefence(game);
		expect(game.barn).toBe(0);
		expect(game.phase).toBe("over");
		const { tick } = game;
		stepDefence(game);
		expect(game.tick).toBe(tick);
	});

	test("a Sniper walks onto the field before it stops to shoot", () => {
		const game = rich();
		doMove(game, plant("pumpkin", 0, 7));
		const r = robot(game, "sniper", DEFENCE.spawnX);
		steps(game, 30);
		expect(r.x).toBeLessThanOrEqual(DEFENCE.tiles * DEFENCE.tile);
	});

	test("a Medic heals the others, never above their full health", () => {
		const game = rich();
		robot(game, "medic", 6000);
		const hurt = robot(game, "heavy", 6500);
		hurt.hp -= 5;
		stepDefence(game);
		expect(hurt.hp).toBe(hurt.maxHp);
	});

	test("a destroyed robot leaves scrap", () => {
		const game = rich();
		doMove(game, plant("squash", 0, 0));
		const { scrap } = game;
		robot(game, "scout", 3000).hp = 1;
		stepDefence(game);
		expect(game.destroyed).toBe(1);
		expect(game.scrap).toBe(scrap + DEFENCE_ROBOTS.scout.scrap);
	});
});

describe("replay", () => {
	test("the server's replay is the fight the browser played", () => {
		for (const day of [null, 1, 2, 3, 4, 5]) {
			const { game, orders } = playGuns(SEED, day);
			expect(game.held).toBeGreaterThan(0);
			expect(replayDefence(SEED, defenceTwist(day), orders, game.tick)).toEqual(
				{
					barn: game.barn,
					destroyed: game.destroyed,
					held: game.held,
					ok: true,
				}
			);
		}
	});

	test("a run given up counts the waves held until then", () => {
		const { game, orders } = playGuns(SEED);
		const half = Math.floor(game.tick / 2);
		const result = replayDefence(
			SEED,
			FREE,
			orders.filter((o) => o.tick <= half),
			half
		);
		expect(result.ok && result.held).toBeLessThan(game.held);
	});

	test("orders the game would not allow are refused", () => {
		const free = (order: DefenceOrder, ticks = 100) =>
			replayDefence(SEED, FREE, [order], ticks);
		const squash = { act: "plant", crop: "squash", lane: 0, tile: 0 } as const;
		expect(free({ act: "dig", lane: 0, tick: 0, tile: 0 })).toEqual({
			ok: false,
			reason: "bad-order",
		});
		expect(free({ ...squash, tick: 101 })).toEqual({
			ok: false,
			reason: "out-of-order",
		});
		expect(
			replayDefence(
				SEED,
				FREE,
				[
					{ ...squash, tick: 9 },
					{ ...squash, tick: 8, tile: 1 },
				],
				100
			)
		).toEqual({ ok: false, reason: "out-of-order" });
		// More crops than the scrap at the start pays for.
		const greedy = Array.from(
			{ length: 6 },
			(_, i): DefenceOrder => ({
				...squash,
				tick: 0,
				tile: i,
			})
		);
		expect(replayDefence(SEED, FREE, greedy, 100)).toEqual({
			ok: false,
			reason: "bad-order",
		});
		expect(replayDefence(SEED, FREE, [], -1).ok).toBe(false);
		expect(replayDefence(SEED, FREE, [], DEFENCE_LIMITS.maxTicks + 1).ok).toBe(
			false
		);
	});

	test("nobody at the crops loses the barn, with no wave held", () => {
		const result = replayDefence(SEED, FREE, [], DEFENCE_LIMITS.maxTicks);
		expect(result).toMatchObject({ barn: 0, ok: true });
	});
});

describe("the daily challenge", () => {
	const noon = new Date(Date.UTC(2026, 11, 26, 12));

	test("one number, seed and twist a UTC day", () => {
		expect(defenceDay(noon)).toBe(3);
		expect(defenceDay(defenceDayEndsAt(noon))).toBe(4);
		expect(defenceDaySeed(3)).toBe(defenceDaySeed(3));
		expect(defenceDaySeed(3)).not.toBe(defenceDaySeed(4));
		expect(defenceTwist(1)).toEqual(defenceTwist(1 + DEFENCE_TWISTS.length));
	});

	test("yesterday's stays open for a few minutes, no other day does", () => {
		const midnight = Date.UTC(2026, 11, 27);
		expect(acceptDefenceDay(3, noon)).toBe(3);
		expect(acceptDefenceDay(2, noon)).toBeNull();
		expect(acceptDefenceDay(4, noon)).toBeNull();
		expect(acceptDefenceDay(3, new Date(midnight + 60_000))).toBe(3);
		expect(acceptDefenceDay(3, new Date(midnight + 6 * 60_000))).toBeNull();
	});

	test("goals count the waves held", () => {
		expect([0, 4, 5, 10, 14, 15, 40].map(goalsReached)).toEqual([
			0, 0, 1, 2, 2, 3, 3,
		]);
		expect(DEFENCE_GOALS.at(-1)?.waves).toBeLessThan(DEFENCE.maxWaves);
	});
});
