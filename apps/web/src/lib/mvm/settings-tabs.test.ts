import { describe, expect, test } from "bun:test";

import {
	newMission,
	newMissionEntry,
	newTank,
	newWave,
	newWaveSpawn,
	type Spawner,
} from "./mission";
import { checkMission } from "./mission-checks";
import { classBot } from "./robot-picks";
import { tabOfCheck, tabsOf } from "./settings-tabs";
import { addMember, groupOf } from "./squad";

const SQUAD = { advanced: true, label: "Squad" };
const labels = (...args: Parameters<typeof tabsOf>) =>
	tabsOf(...args).map(({ label }) => label);

describe("the tabs of a squad's settings", () => {
	test("follow what it sends", () => {
		const bot = classBot("Soldier");
		const group = groupOf(bot, "Squad");
		expect(labels(bot, SQUAD)).toEqual([
			"Robot",
			"Items",
			"Cosmetics",
			"Squad",
			"Advanced",
		]);
		expect(labels(newTank(), SQUAD)).toEqual(["Tank", "Squad", "Advanced"]);
		expect(labels(addMember(group, newTank()), SQUAD)).toEqual([
			"Robots",
			"Items",
			"Cosmetics",
			"Squad",
			"Advanced",
		]);
		expect(labels(null, SQUAD)).toEqual(["Robot", "Squad", "Advanced"]);
	});

	test("have nothing around a template of one robot", () => {
		expect(labels(classBot("Medic"))).toEqual([
			"Robot",
			"Items",
			"Cosmetics",
			"Advanced",
		]);
		expect(labels(newTank())).toEqual(["Tank", "Advanced"]);
		expect(labels(null, { advanced: false, label: "Squad" })).toEqual([
			"Robot",
			"Squad",
		]);
	});
});

/** The tabs with a mark for a squad, in the order of its checks. */
function marked(patch: Partial<ReturnType<typeof newWaveSpawn>>) {
	const spawn = {
		...newWaveSpawn(),
		spawner: classBot("Scout") as Spawner,
		where: ["spawnbot"],
		...patch,
	};
	const mission = {
		...newMission(),
		waves: [{ ...newWave(), spawns: [spawn] }],
	};
	return checkMission(mission)
		.filter((check) => check.spawnId === spawn.id)
		.map(tabOfCheck);
}

describe("the tab a check is on", () => {
	test("is the one with its setting", () => {
		expect(marked({ spawner: null })).toEqual(["robot"]);
		expect(marked({ spawner: { ...classBot("Scout"), health: "x" } })).toEqual([
			"robot",
		]);
		expect(marked({ where: [] })).toEqual(["squad"]);
		expect(marked({ totalCurrency: "x" })).toEqual(["squad"]);
		expect(marked({ waitForAllDead: "nobody" })).toEqual(["squad"]);
		expect(marked({ extra: [{ key: "NotAKey", value: "1" }] })).toEqual([
			"advanced",
		]);
	});

	test("is known for a support mission too", () => {
		const entry = {
			...newMissionEntry(),
			beginAtWave: "x",
			spawner: classBot("Spy"),
			where: [],
		};
		const mission = {
			...newMission(),
			missions: [entry],
			waves: [newWave()],
		};
		const tabs = checkMission(mission)
			.filter((check) => check.entryId === entry.id)
			.map(tabOfCheck);
		expect(tabs).toEqual(["squad", "squad"]);
	});
});
