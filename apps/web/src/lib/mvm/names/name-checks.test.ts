import { describe, expect, test } from "bun:test";

import {
	type Mission,
	newMission,
	newMissionEntry,
	newTank,
	newWave,
	newWaveSpawn,
	type WaveSpawn,
} from "../mission";
import { loadMapPlaces, placeChecks } from "./name-checks";

const withSquad = (
	patch: Partial<WaveSpawn>,
	more: Partial<Mission> = {}
): Mission => ({
	...newMission(),
	waves: [{ ...newWave(), spawns: [{ ...newWaveSpawn(), ...patch }] }],
	...more,
});

const messagesFor = async (mission: Mission) =>
	placeChecks(mission, await loadMapPlaces(mission.map)).map(
		({ message }) => message
	);

describe("places the map does not have", () => {
	test("a new mission has none", async () => {
		expect(await messagesFor(newMission())).toEqual([]);
	});

	test("a spawn point of another map", async () => {
		const mission = withSquad({
			where: ["SpawnBot_Left", "spawnbot_main0", "Behind", "spawnbot_main0"],
		});
		expect(await messagesFor(mission)).toEqual([
			"Wave 1, Spawn 1: mvm_decoy has no spawn point spawnbot_main0, so nobody comes from there",
		]);
	});

	test("a support mission and a tank", async () => {
		const mission = withSquad(
			{ spawner: { ...newTank(), startNode: "tank_path_a_10" }, where: ["x"] },
			{
				missions: [
					{ ...newMissionEntry(), where: ["spawnbot_mission_sentrybuster"] },
				],
			}
		);
		expect(await messagesFor(mission)).toEqual([
			"Wave 1, Spawn 1: mvm_decoy has no tank path point tank_path_a_10, so the tank has no way to drive",
			"Support mission 1: mvm_decoy has no spawn point spawnbot_mission_sentrybuster, so nobody comes from there",
		]);
	});

	test("a point the mission makes itself is there", async () => {
		const point = {
			key: "ExtraSpawnPoint",
			value: [{ key: "Name", value: "Roof" }],
		};
		expect(
			await messagesFor(withSquad({ where: ["roof"] }, { extra: [point] }))
		).toEqual([]);
	});

	test("a map that is not listed is not judged", async () => {
		for (const map of ["", "mvm_not_listed", "__proto__"]) {
			expect(
				// biome-ignore lint/performance/noAwaitInLoops: one map after another
				await messagesFor(withSquad({ where: ["anything"] }, { map }))
			).toEqual([]);
		}
	});
});
