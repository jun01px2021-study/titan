import { describe, expect, test } from "bun:test";

import { newBot, newTank, newWaveSpawn, type WaveSpawn } from "./mission";
import { addMember, groupOf } from "./squad";
import { clock, ticksOf, waveTimeline } from "./wave-timeline";

/** Four robots in twos: the first pair at 0:10, the next 5 seconds later. */
const squad = (patch: Partial<WaveSpawn> = {}): WaveSpawn => ({
	...newWaveSpawn(),
	maxActive: "4",
	spawnCount: "2",
	totalCount: "4",
	totalCurrency: "100",
	waitBeforeStarting: "10",
	waitBetweenSpawns: "5",
	...patch,
});

const tank = (patch: Partial<WaveSpawn> = {}): WaveSpawn => ({
	...squad(),
	maxActive: "1",
	spawnCount: "1",
	spawner: newTank(),
	totalCount: "1",
	waitBeforeStarting: "0",
	...patch,
});

const run = (...spawns: WaveSpawn[]) => {
	const timeline = waveTimeline({ spawns });
	const row = (spawn: WaveSpawn) => {
		const found = timeline.rows.find(({ id }) => id === spawn.id);
		if (!found) {
			throw new Error("the squad has no row");
		}
		return found;
	};
	return { row, timeline };
};

describe("the wave timeline", () => {
	test("sends groups at their own times while there is room", () => {
		const one = squad();
		const { row, timeline } = run(one);
		expect(row(one).groups).toEqual([
			{ at: 10, count: 2, sure: true },
			{ at: 15, count: 2, sure: true },
		]);
		expect(row(one).end).toBe(30);
		expect(timeline).toMatchObject({
			credits: 100,
			ends: "won",
			length: 30,
			peak: 4,
		});
	});

	test("credits that split unevenly over the robots add up to a whole number", () => {
		const one = squad({ maxActive: "22", totalCount: "22" });
		const { timeline } = run({ ...one, totalCurrency: "600" });
		expect(timeline.credits).toBe(600);
	});

	test("a group that needs room waits for kills, which is a guess", () => {
		const one = squad({ maxActive: "2" });
		expect(run(one).row(one).groups).toEqual([
			{ at: 10, count: 2, sure: true },
			{ at: 25, count: 2, sure: false },
		]);
	});

	test("the wait after death runs from the last death", () => {
		const one = squad({ afterDeath: true });
		expect(run(one).row(one).groups).toEqual([
			{ at: 10, count: 2, sure: true },
			{ at: 30, count: 2, sure: false },
		]);
	});

	test("a squad waits for others to have come or to be dead", () => {
		const first = squad({ name: "First" });
		const come = squad({ waitBeforeStarting: "5", waitForAllSpawned: "first" });
		const dead = squad({ waitBeforeStarting: "5", waitForAllDead: "FIRST" });
		const { row, timeline } = run(dead, come, first);
		expect(row(come).groups[0]).toEqual({ at: 20, count: 2, sure: true });
		expect(row(come).waits).toEqual([{ after: "spawned", name: "first" }]);
		expect(row(dead).groups[0]).toEqual({ at: 35, count: 2, sure: false });
		expect(timeline.rows.map(({ index }) => index)).toEqual([2, 1, 0]);
	});

	test("a wait for a name no squad has holds nothing up", () => {
		const one = squad({ waitForAllDead: "gone" });
		const { row } = run(one);
		expect(row(one).groups[0]?.at).toBe(10);
		expect(row(one).waits).toEqual([]);
	});

	test("says when a squad can never come", () => {
		const a = squad({ name: "a", waitForAllDead: "b" });
		const b = squad({ name: "b", waitForAllDead: "a" });
		const loop = run(a, b);
		expect(loop.row(a).never).toBe("wait");
		expect(loop.timeline.ends).toBe("stuck");
		const crowd = squad({ maxActive: "1" });
		expect(run(crowd).row(crowd).never).toBe("numbers");
		const one = squad();
		const late = squad({ support: "limited", waitBeforeStarting: "500" });
		const won = run(one, late);
		expect(won.row(late).never).toBe("late");
		expect(won.timeline.length).toBe(30);
	});

	test("support keeps coming until the tank is dead", () => {
		const boss = tank();
		const helpers = squad({ maxActive: "2", support: "unlimited" });
		const { row, timeline } = run(boss, helpers);
		expect(row(boss).lane).toBe("tank");
		expect(row(helpers)).toMatchObject({ count: null, lane: "support" });
		expect(row(helpers).groups.length).toBeGreaterThan(2);
		expect(timeline).toMatchObject({ length: 80, peak: 2 });
		expect(timeline.credits).toBe(200);
	});

	test("a wave of only support has no end of its own", () => {
		const { timeline } = run(squad({ support: "unlimited" }));
		expect(timeline.ends).toBe("support");
		expect(timeline.length).toBeGreaterThanOrEqual(60);
	});

	test("a squad comes whole, whatever its group size says", () => {
		const pair = addMember(groupOf(newBot(), "Squad"), newBot());
		const one = squad({ spawnCount: "1", spawner: pair });
		expect(
			run(one)
				.row(one)
				.groups.map(({ count }) => count)
		).toEqual([2, 2]);
	});

	test("never has more robots alive than the game has room for", () => {
		const big = { maxActive: "20", spawnCount: "10", totalCount: "40" };
		const { timeline } = run(squad(big), squad(big));
		expect(timeline.peak).toBe(22);
		expect(timeline.ends).toBe("won");
	});

	test("survives numbers without a brake", () => {
		const { timeline } = run(
			squad(),
			tank({
				maxActive: "",
				support: "unlimited",
				waitBetweenSpawns: "0",
			})
		);
		expect(timeline.ends).toBe("won");
	});

	test("writes times and round ticks", () => {
		expect([0, 5.4, 80, 605].map(clock)).toEqual([
			"0:00",
			"0:05",
			"1:20",
			"10:05",
		]);
		expect(ticksOf(80)).toEqual([0, 30, 60]);
		expect(ticksOf(20)).toEqual([0, 5, 10, 15]);
	});
});
