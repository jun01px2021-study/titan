import { describe, expect, test } from "bun:test";

import { MISSION_FILE_MAX_BYTES } from "./staff-mission-pools";
import {
	mapOfMission,
	missionMaps,
	planMissionFile,
} from "./staff-mission-uploads";

const MAPS = ["mvm_alps", "mvm_alps_rc2", "mvm_bigrock"];
const plan = (name: string, size = 100) =>
	planMissionFile({ name, size }, MAPS);

describe("missionMaps", () => {
	test("the library and the maps with missions, MvM only, once each", () => {
		expect(
			missionMaps({
				library: ["MvM_Alps", "pl_upward"],
				missionCounts: { mvm_alps: 3, mvm_bigrock: 1 },
			})
		).toEqual(["mvm_alps", "mvm_bigrock"]);
	});
});

describe("mapOfMission", () => {
	test("the longest map name wins", () => {
		expect(mapOfMission("mvm_alps_rc2_adv_x", MAPS)).toBe("mvm_alps_rc2");
		expect(mapOfMission("mvm_alps_adv_x", MAPS)).toBe("mvm_alps");
	});

	test("a name that only looks alike is no match", () => {
		expect(mapOfMission("mvm_alpspeak_adv_x", MAPS)).toBeNull();
	});
});

describe("planMissionFile", () => {
	test("finds the map in the file name, in lower case", () => {
		expect(plan(" MvM_Alps_Adv_Night.POP ")).toEqual({
			map: "mvm_alps",
			mission: "mvm_alps_adv_night",
			problem: null,
		});
	});

	const REFUSED: [string, number, string][] = [
		["mvm_alps_adv_x.zip", 100, "is an archive"],
		["mvm_alps_adv_x.pop.bz2", 100, "is an archive"],
		["mvm_alps.bsp", 100, "is not a .pop file"],
		["mvm_alps_adv_x", 100, "is not a .pop file"],
		["mvm_alps_adv_x.pop", 0, "is empty"],
		["mvm_alps_adv_x.pop", MISSION_FILE_MAX_BYTES + 1, "is bigger than 512 KB"],
		["mvm_alps_adv x.pop", 100, "a mission name has letters"],
		["mvm_nowhere_adv_x.pop", 100, "None of our maps fits"],
		["mvm_alps.pop", 100, "needs a name of its own"],
	];
	for (const [name, size, words] of REFUSED) {
		test(`refuses ${name} of ${size} bytes`, () => {
			const { map, problem } = plan(name, size);
			expect(map).toBeNull();
			expect(problem).toContain(words);
		});
	}

	test("takes the biggest file", () => {
		expect(
			plan("mvm_alps_adv_x.pop", MISSION_FILE_MAX_BYTES).problem
		).toBeNull();
	});
});
