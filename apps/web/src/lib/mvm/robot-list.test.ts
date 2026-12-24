import { expect, test } from "bun:test";

import { newMissionEntry, newTank, newWave, newWaveSpawn } from "./mission";
import { robotList } from "./robot-list";
import { classBot } from "./robot-picks";
import { addMember, groupOf } from "./squad";

test("each different robot of a mission is listed once", () => {
	const squad = addMember(
		groupOf(classBot("Medic"), "Squad"),
		classBot("Pyro")
	);
	const spawns = [classBot("Pyro"), squad, newTank(), null].map((spawner) => ({
		...newWaveSpawn(),
		spawner,
	}));
	const listed = robotList({
		missions: [
			{ ...newMissionEntry(), spawner: classBot("Spy") },
			{ ...newMissionEntry(), spawner: classBot("Medic") },
		],
		waves: [{ ...newWave(), spawns }],
	});
	expect(listed.map(({ botClass }) => botClass)).toEqual([
		"Pyro",
		"Medic",
		"Spy",
	]);
});
