import { describe, expect, test } from "bun:test";

import { moveMission, placeWave } from "./map-spots";
import {
	type Mission,
	newMission,
	newMissionEntry,
	newTank,
	newWave,
	type Spawner,
	type Wave,
	type WaveSpawn,
} from "./mission";
import { checkMission } from "./mission-checks";
import { squadOf } from "./presets/pieces";
import { classBot, templateBot } from "./robot-picks";
import { addMember, groupOf } from "./squad";
import { withSpawner } from "./squad-numbers";
import { pickedWait, waitFor, waitPicks } from "./squad-waits";
import { waveTimeline } from "./wave-timeline";

const DECOY = { map: "mvm_decoy", templates: [] };
const GIANT = templateBot("T_TFBot_Giant_Soldier");

const counts = ({ maxActive, spawnCount, totalCount }: WaveSpawn) => [
	totalCount,
	maxActive,
	spawnCount,
];

/** One robot after the other put into a squad together, as in the editor. */
function grown(first: WaveSpawn, ...robots: Parameters<typeof addMember>[1][]) {
	const { spawner } = first;
	if (!spawner || spawner.kind === "raw") {
		throw new Error("starts with one robot");
	}
	let raw = groupOf(spawner, "Squad");
	let spawn = withSpawner(first, raw, DECOY);
	for (const robot of robots) {
		raw = addMember(raw, robot);
		spawn = withSpawner(spawn, raw, DECOY);
	}
	return spawn;
}

const waveOf = (...spawns: WaveSpawn[]): Wave => ({ ...newWave(), spawns });
const missionOf = (...waves: Wave[]): Mission => ({ ...newMission(), waves });

describe("how many come", () => {
	test("a giant and a tank come alone, small robots as a crowd", () => {
		expect(counts(squadOf(GIANT))).toEqual(["1", "1", "1"]);
		expect(counts(squadOf(newTank()))).toEqual(["1", "1", "1"]);
		expect(counts(squadOf(classBot("Scout")))).toEqual(["16", "8", "4"]);
	});

	test("a squad always comes whole", () => {
		const medic = classBot("Medic");
		expect(counts(grown(squadOf(GIANT), medic, medic))).toEqual([
			"3",
			"3",
			"3",
		]);
		expect(counts(grown(squadOf(classBot("Soldier")), medic, medic))).toEqual([
			"18",
			"6",
			"3",
		]);
	});

	test("numbers set by hand keep their groups", () => {
		const own = {
			...squadOf(classBot("Soldier")),
			maxActive: "8",
			spawnCount: "2",
			totalCount: "12",
		};
		expect(counts(withSpawner(own, classBot("Pyro"), DECOY))).toEqual([
			"12",
			"8",
			"2",
		]);
		const medic = classBot("Medic");
		expect(counts(grown(own, medic, medic))).toEqual(["18", "12", "3"]);
	});

	test("a robot changed to a tank and back works both ways", () => {
		const scouts = squadOf(classBot("Scout"));
		const tank = withSpawner(scouts, newTank(), DECOY);
		expect(counts(tank)).toEqual(["1", "1", "1"]);
		expect(tank.spawner).toMatchObject({ startNode: "boss_path_b1" });
		const back = withSpawner(squadOf(newTank()), classBot("Scout"), DECOY);
		expect(back.where).toEqual(["spawnbot"]);
		expect(counts(back)).toEqual(["16", "8", "4"]);
	});

	test("a setting of the robot changes no number", () => {
		const scouts = squadOf(classBot("Scout"));
		const big: Spawner = { ...classBot("Scout"), scale: "1.9" };
		expect(counts(withSpawner(scouts, big, DECOY))).toEqual(counts(scouts));
	});
});

describe("what a squad waits for", () => {
	test("a squad without a name gets one when it is picked", () => {
		const [first, second, third] = [
			squadOf(GIANT),
			squadOf(GIANT),
			squadOf(newTank()),
		];
		const wave = waveOf(first, second, third);
		const picks = waitPicks(wave, third);
		expect(picks.map(({ label }) => label)).toEqual([
			"1. Giant Soldier",
			"2. Giant Soldier",
		]);
		const once = waitFor(
			wave,
			third.id,
			"waitForAllDead",
			picks[0]?.value ?? ""
		);
		const again = waitPicks(once, third);
		const twice = waitFor(
			once,
			third.id,
			"waitForAllSpawned",
			again[1]?.value ?? ""
		);
		expect(twice.spawns.map(({ name }) => name)).toEqual([
			"Giant Soldier",
			"Giant Soldier 2",
			"",
		]);
		expect(twice.spawns[2]).toMatchObject({
			waitForAllDead: "Giant Soldier",
			waitForAllSpawned: "Giant Soldier 2",
		});
		const none = waitFor(twice, third.id, "waitForAllDead", null);
		expect(none.spawns[2]?.waitForAllDead).toBe("");
	});

	test("a squad never waits for itself", () => {
		const first = { ...squadOf(GIANT), name: "Boss" };
		const second = { ...squadOf(GIANT), name: "Boss" };
		const wave = waveOf(first, second);
		const next = waitFor(wave, second.id, "waitForAllDead", "Boss");
		expect(next.spawns[1]).toMatchObject({
			name: "Boss 2",
			waitForAllDead: "Boss",
		});
		expect(waveTimeline(next).ends).toBe("won");
	});

	test("names match in any capitals, and one that is gone still shows", () => {
		const boss = { ...squadOf(GIANT), name: "Boss" };
		const late = {
			...squadOf(newTank()),
			waitForAllDead: "boss",
			waitForAllSpawned: "Old",
		};
		const picks = waitPicks(waveOf(boss, late), late);
		expect(picks).toHaveLength(2);
		expect(pickedWait(picks, late.waitForAllDead)).toBe("Boss");
		expect(picks[1]).toEqual({ label: "Old", value: "Old" });
		expect(pickedWait(picks, "")).toBeNull();
	});
});

test("a giant, a squad and a tank make a wave without a name typed", () => {
	const giant = squadOf(GIANT);
	const pocket = grown(squadOf(classBot("Soldier")), classBot("Medic"));
	const tank = withSpawner(squadOf(newTank()), newTank(), DECOY);
	const wave = placeWave(waveOf(giant, pocket, tank), "mvm_decoy");
	const [pick] = waitPicks(wave, tank);
	const ready = waitFor(wave, tank.id, "waitForAllDead", pick?.value ?? "");
	expect(checkMission(missionOf(ready))).toEqual([]);
	expect(waveTimeline(ready).ends).toBe("won");
	expect(ready.spawns[2]?.spawner).toMatchObject({ startNode: "boss_path_b1" });
});

describe("a mission on another map", () => {
	const mission: Mission = {
		...missionOf(
			placeWave(waveOf(squadOf(GIANT), squadOf(newTank())), "mvm_decoy")
		),
		missions: [newMissionEntry()],
	};

	test("comes from that map's own places", () => {
		const moved = moveMission(mission, "mvm_mannhattan");
		expect(moved.map).toBe("mvm_mannhattan");
		expect(moved.waves[0]?.spawns[0]?.where).toEqual([
			"spawnbot_main0",
			"spawnbot_main1",
			"spawnbot_main2",
		]);
		expect(moved.missions[0]?.where).toEqual([
			"spawnbot_mission_sniper0",
			"spawnbot_mission_sniper1",
		]);
		const back = moveMission(moved, "mvm_rottenburg");
		expect(back.waves[0]?.spawns[0]?.where).toEqual(["spawnbot"]);
		expect(back.waves[0]?.spawns[1]?.where).toEqual([]);
		expect(back.waves[0]?.spawns[1]?.spawner).toMatchObject({
			startNode: "tank_path_a_10",
		});
		expect(back.missions[0]?.where).toEqual(["spawnbot_mission_sniper"]);
	});

	test("keeps a place that was typed in", () => {
		const own = { ...squadOf(GIANT), where: ["my_spawn", "spawnbot_left"] };
		const moved = moveMission(missionOf(waveOf(own)), "mvm_coaltown");
		expect(moved.waves[0]?.spawns[0]?.where).toEqual(["my_spawn", "spawnbot"]);
	});
});
