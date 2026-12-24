import { describe, expect, test } from "bun:test";

import { parseKv } from "./keyvalues";
import { newMission, popFileName } from "./mission";
import { checkMission } from "./mission-checks";
import { exportPop, RAFMOD_NOTE } from "./pop-export";
import { importPop } from "./pop-import";

const RAFMOD_POP = `#base robot_giant.pop
// a community mission
WaveSchedule
{
	StartingCurrency 1200
	Wave
	{
		WaveSpawn
		{
			Where spawnbot
			TotalCount 4
			Squad
			{
				TFBot { Class Medic }
				TFBot { Class Soldier }
			}
		}
		WaveSpawn
		{
			Where spawnbot
			TotalCount 1
			TFBot
			{
				Template T_TFBot_Giant_Soldier
				Attributes MiniBoss
				ItemAttributes
				{
					ItemName "TF_WEAPON_ROCKETLAUNCHER"
					"damage bonus" 2
				}
				CharacterAttributes
				{
					"move speed bonus" 0.5
				}
				UseHumanModel 1 [$WIN32]
			}
		}
	}
}
`;

describe("parseKv", () => {
	test("reads blocks, #base lines, comments and conditions", () => {
		const parsed = parseKv(
			'#base a.pop\n// note\nRoot { Key "a b" [$X] Inner { K 1 } }'
		);
		expect(parsed.ok).toBe(true);
		if (parsed.ok) {
			expect(parsed.file.bases).toEqual(["a.pop"]);
			expect(parsed.file.nodes).toEqual([
				{
					key: "Root",
					note: { above: [" note"] },
					value: [
						{ key: "Key", value: "a b", when: "[$X]" },
						{ key: "Inner", value: [{ key: "K", value: "1" }] },
					],
				},
			]);
		}
	});

	test("says when a block is never closed", () => {
		expect(parseKv("Root { Key 1").ok).toBe(false);
		expect(parseKv("Key 1 }").ok).toBe(false);
	});
});

describe("pop export and import", () => {
	test("a new mission reads back to the same file", () => {
		const text = exportPop(newMission());
		const back = importPop(text, { map: "mvm_decoy" });
		expect(back.ok).toBe(true);
		if (back.ok) {
			expect(exportPop(back.mission)).toBe(text);
			expect(back.mission.needsRafmod).toBe(false);
		}
	});

	test("a rafmod mission keeps every key it does not edit", () => {
		const read = importPop(RAFMOD_POP, {
			fileName: "mvm_bigrock_giants.pop",
			map: "mvm_decoy",
		});
		expect(read.ok).toBe(true);
		if (!read.ok) {
			return;
		}
		const { mission } = read;
		expect(mission.map).toBe("mvm_bigrock");
		expect(mission.name).toBe("giants");
		expect(mission.needsRafmod).toBe(true);
		const [squad, giant] = mission.waves[0]?.spawns ?? [];
		expect(squad?.spawner?.kind).toBe("raw");
		const bot = giant?.spawner;
		expect(bot?.kind).toBe("bot");
		if (bot?.kind === "bot") {
			expect(bot.template).toBe("T_TFBot_Giant_Soldier");
			expect(bot.attributes).toEqual(["MiniBoss"]);
			expect(bot.itemAttributes[0]?.item).toBe("TF_WEAPON_ROCKETLAUNCHER");
			expect(bot.characterAttributes[0]?.name).toBe("move speed bonus");
			expect(bot.extra).toEqual([
				{ key: "UseHumanModel", value: "1", when: "[$WIN32]" },
			]);
		}
		const text = exportPop(mission);
		expect(text.startsWith(RAFMOD_NOTE)).toBe(true);
		expect(text).toContain("UseHumanModel 1 [$WIN32]");
		expect(text).toContain("// a community mission");
		expect(text).toContain('"damage bonus" 2');
		expect(text).toContain("#base robot_giant.pop");
		const again = importPop(text, { map: "mvm_decoy" });
		expect(again.ok && exportPop(again.mission)).toBe(text);
	});

	test("a file with no blocks is refused", () => {
		expect(importPop("StartingCurrency 400", { map: "mvm_decoy" }).ok).toBe(
			false
		);
	});
});

describe("checkMission", () => {
	test("a new mission has nothing to fix", () => {
		expect(checkMission(newMission())).toEqual([]);
	});

	test("a WaveSpawn with nothing to spawn is an error", () => {
		const mission = newMission();
		const spawn = mission.waves[0]?.spawns[0];
		if (spawn) {
			spawn.spawner = null;
		}
		const [first] = checkMission(mission);
		expect(first?.level).toBe("error");
		expect(first?.message).toContain("add a robot or a tank");
	});
});

test("popFileName joins the map and a slug of the name", () => {
	expect(popFileName({ map: "mvm_decoy", name: "Big Rock Advanced!" })).toBe(
		"mvm_decoy_big_rock_advanced.pop"
	);
});
