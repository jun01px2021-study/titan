import { describe, expect, test } from "bun:test";

import type { KvNode } from "./keyvalues";
import { type Mission, newBot, newMission, newWave } from "./mission";
import { exportPop, RAFMOD_NOTE } from "./pop-export";
import { importPop } from "./pop-import";
import {
	rafmodOptions,
	usesOf,
	withNeededRafmod,
	withRafmodNeed,
} from "./rafmod-need";

const LIMIT: KvNode = { key: "RobotLimit", value: "30" };

const opened = (source: string): Mission => {
	const read = importPop(source, { map: "mvm_decoy" });
	if (!read.ok) {
		throw new Error(read.error);
	}
	return withNeededRafmod(read.mission);
};

describe("withRafmodNeed", () => {
	test("follows the first and the last Rafmod option", () => {
		const plain = newMission();
		const used = withRafmodNeed(plain, { ...plain, extra: [LIMIT] });
		expect(used.needsRafmod).toBe(true);
		const renamed = withRafmodNeed(used, { ...used, name: "Other" });
		expect(renamed.needsRafmod).toBe(true);
		const cleared = withRafmodNeed(renamed, { ...renamed, extra: [] });
		expect(cleared.needsRafmod).toBe(false);
	});

	test("counts an attribute only Rafmod reads", () => {
		const mission = newMission();
		const wave = newWave();
		const [spawn] = wave.spawns;
		if (!spawn) {
			throw new Error("a new wave has a squad");
		}
		spawn.spawner = {
			...newBot(),
			characterAttributes: [{ id: "a", name: "airblast dashes", value: "1" }],
		};
		expect(
			withRafmodNeed(mission, { ...mission, waves: [wave] }).needsRafmod
		).toBe(true);
	});

	test("keeps the mark of a file that uses nothing we know", () => {
		const mission = opened("// Needs rafmod\nWaveSchedule { Wave { } }");
		const edited = withRafmodNeed(mission, { ...mission, name: "Other" });
		expect(edited.needsRafmod).toBe(true);
		expect(exportPop(edited).startsWith(RAFMOD_NOTE)).toBe(true);
	});

	test("keeps the mark while a key nobody knows is left", () => {
		const mission = opened("WaveSchedule { Moonshot 1 RobotLimit 30 }");
		const edited = withRafmodNeed(mission, {
			...mission,
			extra: mission.extra.filter(({ key }) => key !== "RobotLimit"),
		});
		expect(edited.needsRafmod).toBe(true);
	});

	test("can be marked and unmarked by hand when nothing says it", () => {
		const mission = newMission();
		const marked = withRafmodNeed(mission, { ...mission, needsRafmod: true });
		expect(marked.needsRafmod).toBe(true);
		expect(
			withRafmodNeed(marked, { ...marked, needsRafmod: false }).needsRafmod
		).toBe(false);
	});
});

test("an opened mission is marked for what only a squad inside it uses", () => {
	const mission = opened(
		"WaveSchedule { Wave { WaveSpawn { Squad { TFBot { Class Spy NoGlow 1 } } } } }"
	);
	expect(mission.needsRafmod).toBe(true);
});

test("an option names every place it stands in once", () => {
	const mission = opened(
		"WaveSchedule { Wave { WaveSpawn { HideIcon 1 } WaveSpawn { HideIcon 1 HideIcon 1 } } }"
	);
	expect(
		rafmodOptions(usesOf(mission)).map(({ places, use }) => [use.name, places])
	).toEqual([["HideIcon", ["Wave 1, Spawn 1", "Wave 1, Spawn 2"]]]);
});
