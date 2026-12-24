import { describe, expect, test } from "bun:test";

import { type Mission, newMission } from "./mission";
import { checkMission } from "./mission-checks";
import { importPop } from "./pop-import";
import { unknownKeyChecks, withUnknownKeys } from "./unknown-keys";

function missionOf(body: string): Mission {
	const read = importPop(`WaveSchedule\n{\n${body}\n}`, { map: "mvm_decoy" });
	if (!read.ok) {
		throw new Error(read.error);
	}
	return read.mission;
}

const messagesOf = (body: string) =>
	unknownKeyChecks(missionOf(body)).map(({ message }) => message);

const NOTHING = "is not a setting TF2 or Rafmod has here, so it does nothing";

describe("keys that nothing reads", () => {
	test("a new mission, stock keys and Rafmod's keys have none", () => {
		expect(unknownKeyChecks(newMission())).toEqual([]);
		expect(
			messagesOf(`
				RobotLimit 30
				Templates { T_Boss { Class Soldier Attributes MiniBoss HideIcon 1 } }
				Mission { Objective Spy Where spawnbot TFBot { Class Spy AlwaysGlow 1 } }
				Wave {
					Explanation { Line hello }
					WaveSpawn {
						HideIcon 1
						Squad {
							FormationSize 100
							TFBot { Class Medic Attributes AlwaysCrit AlwaysGlow 1 }
						}
					}
				}`)
		).toEqual([]);
	});

	test("names a slip, where it stands and what was likely meant", () => {
		expect(
			messagesOf(`
				Wave {
					WaveSpawn { HideIcno 1 TFBot { Class Spy Moonshot 1 } }
				}`)
		).toEqual([
			`Wave 1, Spawn 1: HideIcno ${NOTHING}. Did you mean HideIcon?`,
			`Wave 1, Spawn 1: Moonshot ${NOTHING}`,
		]);
	});

	test("looks in squads and templates, and says each key once", () => {
		expect(
			messagesOf(`
				Templates { T_Boss { Class Soldier Moonshot 1 } }
				Wave { WaveSpawn { Squad {
					TFBot { Class Medic Moonshot 1 }
					TFBot { Class Scout moonshot 1 }
				} } }`)
		).toEqual([
			`Mission settings: in template T_Boss, Moonshot ${NOTHING}`,
			`Wave 1, Spawn 1: moonshot ${NOTHING}`,
		]);
	});

	test("leaves blocks alone whose names are the maker's", () => {
		expect(
			messagesOf(`Wave { WaveSpawn { TFBot {
				Class Spy
				CharacterAttributes { "no such attribute" 1 }
				EventChangeAttributes { MyOwnName { Skill Hard } }
			} } }`)
		).toEqual([]);
	});
});

test("an unknown key is told once, not as a key that needs Rafmod", () => {
	const mission = missionOf(
		"Wave { WaveSpawn { Where spawnbot TotalCount 1 Moonshot 1 HideIcon 1 TFBot { Class Spy } } }"
	);
	const plain = { ...mission, needsRafmod: false };
	const details = withUnknownKeys(plain, checkMission(plain)).map(
		({ detail, key }) => [key, detail.includes("without Rafmod")]
	);
	expect(details).toEqual([
		["HideIcon", true],
		["Moonshot", false],
	]);
});
