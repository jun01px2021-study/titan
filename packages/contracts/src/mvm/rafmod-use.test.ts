import { describe, expect, test } from "bun:test";

import { newMission } from "./mission";
import { importPop } from "./pop-import";
import { rafmodOptions, rafmodUses } from "./rafmod-use";

/** The uses of a WaveSchedule with this inside, as "place: name". */
function usesIn(body: string) {
	const read = importPop(`WaveSchedule\n{\n${body}\n}`, { map: "mvm_decoy" });
	if (!read.ok) {
		throw new Error(read.error);
	}
	return rafmodUses(read.mission).map(({ name, place }) => `${place}: ${name}`);
}

const spawnOf = (body: string) =>
	usesIn(`Wave { WaveSpawn { Name first ${body} } }`);
const FIRST = "Wave 1, first";

describe("rafmodUses", () => {
	test("finds nothing in a new mission or in stock keys", () => {
		expect(rafmodUses(newMission())).toEqual([]);
		expect(
			usesIn(`
				Templates { T_Giant { Class Heavyweapons Scale 1.75 ClassIcon heavy } }
				PeriodicSpawn { Where spawnbot TFBot { Class Scout } }
				Mission { Objective Spy TFBot { Class Spy Tag bot } }
				Wave {
					WaveSpawn {
						Squad {
							FormationSize 100
							TFBot {
								Class Medic
								WeaponRestrictions MeleeOnly
								ItemAttributes { ItemName TF_WEAPON_MEDIGUN "damage bonus" 2 }
								EventChangeAttributes { Default { Tag a Attributes AlwaysCrit } }
							}
						}
					}
					WaveSpawn { SentryGun { Level 2 } }
				}`)
		).toEqual([]);
	});

	test("finds keys of the mission, a wave, a squad and a support mission", () => {
		expect(
			usesIn(`
				RobotLimit 30
				Mission { Objective Sniper TargetBluSentries 1 TFBot { Class Sniper } }
				Wave {
					Explanation { Line hello }
					WaveSpawn { Name first HideIcon 1 Tank { Model { Default a.mdl } } }
				}`)
		).toEqual([
			"Mission settings: RobotLimit",
			"Wave 1: Explanation",
			`${FIRST}: Model`,
			`${FIRST}: HideIcon`,
			"Support mission 1: TargetBluSentries",
		]);
	});

	test("finds keys, values and attributes of a robot", () => {
		expect(
			spawnOf(`TFBot {
				Class Engineer
				weaponrestrictions pdaonly
				AlwaysGlow 1
				ItemAttributes { ItemName TF_WEAPON_WRENCH "airblast dashes" 1 }
				CharacterAttributes { "damage bonus" 2 "Fires Milk Bolt" 1 }
			}`)
		).toEqual([
			`${FIRST}: WeaponRestrictions PDAOnly`,
			`${FIRST}: AlwaysGlow`,
			`${FIRST}: airblast dashes`,
			`${FIRST}: Fires Milk Bolt`,
		]);
	});

	test("looks inside raw squads, events and templates", () => {
		expect(
			spawnOf(`Squad { RandomChoice { Mob { Count 3 TFBot {
				EventChangeAttributes { Default {
					WeaponRestrictions BuildingOnly
					CharacterAttributes { "airblast dashes" 1 }
				} }
			} } } }`)
		).toEqual([
			`${FIRST}: WeaponRestrictions BuildingOnly`,
			`${FIRST}: airblast dashes`,
		]);
		expect(
			usesIn("Templates { T_One { Class Scout NoGlow 1 HideIcon 1 } }")
		).toEqual(["Template T_One: NoGlow", "Template T_One: HideIcon"]);
	});

	test("finds Rafmod's own spawners and names one inside only once", () => {
		expect(
			spawnOf("PointTemplate { Name boss ClassIcon tank IsMiniBoss 1 }")
		).toEqual([`${FIRST}: PointTemplate`]);
		expect(spawnOf("HalloweenBoss { BossType HHH }")).toEqual([
			`${FIRST}: HalloweenBoss`,
		]);
	});

	test("ignores keys nobody knows", () => {
		expect(spawnOf("Moonshot 1 TFBot { Class Scout Moonshot 1 }")).toEqual([]);
	});

	test("carries the place by id, and lists each option once", () => {
		const read = importPop(
			"WaveSchedule { Wave { WaveSpawn { HideIcon 1 TFBot { Class Spy } } WaveSpawn { hideicon 1 } } }",
			{ map: "mvm_decoy" }
		);
		if (!read.ok) {
			throw new Error(read.error);
		}
		const [wave] = read.mission.waves;
		const uses = rafmodUses(read.mission);
		expect(uses.map((use) => use.spawnId)).toEqual(
			(wave?.spawns ?? []).map((spawn) => spawn.id)
		);
		expect(uses.every((use) => use.waveId === wave?.id)).toBe(true);
		expect(rafmodOptions(uses).map((use) => use.name)).toEqual(["HideIcon"]);
	});
});
