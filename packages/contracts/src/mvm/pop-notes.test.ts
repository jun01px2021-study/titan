// A mission opened and exported keeps its maker's comments and conditions
// (#919), and a file with a slip the game reads over opens too.
import { describe, expect, test } from "bun:test";

import { parseKv } from "./keyvalues";
import type { Mission } from "./mission";
import { exportPop } from "./pop-export";
import { importPop } from "./pop-import";

/** A comment to the end of its line, with the space before it. */
const COMMENT = / ?\/\/.*$/;

const WRITTEN = `// By a mapper
// Play it with six
#base robot_giant.pop
#base robot_standard.pop

// The mission
WaveSchedule
{
	// Money for the first wave
	StartingCurrency 800 // was 600
	CustomUpgradesFile "my upgrades.txt" [$SIGSEGV]
	Wave // Wave 1
	{
		// The first squad
		WaveSpawn
		{
			Where spawnbot_left // left door
			Where spawnbot_right
			TotalCount 4
			TFBot
			{
				Class Scout
				Skill Hard // fast
				Attributes AlwaysCrit
				ItemAttributes
				{
					ItemName TF_WEAPON_SCATTERGUN // the gun
					"damage bonus" 2 // twice
					// nothing more
				}
				UseHumanModel 1 [$SIGSEGV] // a person
				// Item "The Bolt Boy"
			}
		} // first squad
		// The end of the wave
	}
}
// The end
`;

function opened(pop: string): { mended: string[]; mission: Mission } {
	const read = importPop(pop, { map: "mvm_decoy" });
	if (!read.ok) {
		throw new Error(read.error);
	}
	return read;
}

const linesOf = (pop: string) =>
	pop
		.split("\n")
		.map((line) => line.trim())
		.filter(Boolean);

describe("a file with comments and conditions", () => {
	const { mended, mission } = opened(WRITTEN);
	const out = exportPop(mission);

	test("comes back with every line it had", () => {
		expect(mended).toEqual([]);
		const lines = linesOf(out);
		for (const line of linesOf(WRITTEN)) {
			expect(lines).toContain(line);
		}
	});

	test("has its comments at the same keys", () => {
		expect(out).toContain("\t// Money for the first wave\n\tStartingCurrency");
		expect(out).toContain('"my upgrades.txt" [$SIGSEGV]\n');
		expect(out).toContain("Wave // Wave 1\n\t{\n\t\t// The first squad\n");
		expect(out).toContain('\t// Item "The Bolt Boy"\n\t\t\t}\n');
		expect(out.endsWith("}\n// The end\n")).toBe(true);
	});

	test("stays the same however often it is opened", () => {
		expect(exportPop(opened(out).mission)).toBe(out);
	});

	test("keeps a comment whose key was changed or taken out", () => {
		const [wave] = mission.waves;
		const [spawn] = wave?.spawns ?? [];
		if (!(wave && spawn)) {
			throw new Error("The squad is gone");
		}
		const changed = exportPop({
			...mission,
			startingCurrency: "900",
			waves: [{ ...wave, spawns: [{ ...spawn, where: ["spawnbot_right"] }] }],
		});
		expect(changed).toContain("StartingCurrency 900 // was 600");
		expect(changed).not.toContain("spawnbot_left");
		expect(changed).toContain("\t// left door\n");
	});

	test("a copy for others has none of them, and the same mission", () => {
		const copy = exportPop(mission, { comments: false });
		const [first, ...rest] = linesOf(copy);
		expect(first).toStartWith("//");
		expect(rest.join("\n")).not.toContain("//");
		expect(rest).toContain("#base robot_giant.pop");
		expect(rest).toContain('CustomUpgradesFile "my upgrades.txt" [$SIGSEGV]');
		expect(rest).toContain("UseHumanModel 1 [$SIGSEGV]");
		const words = linesOf(out)
			.map((line) => line.replace(COMMENT, ""))
			.filter(Boolean);
		expect(rest).toEqual(words);
	});

	test("cannot end a comment or a condition early", () => {
		const text = exportPop({
			...mission,
			extra: [
				{
					key: "A",
					note: { beside: "one\nWave { }" },
					value: "1",
					when: "[$X]\nB 2",
				},
			],
		});
		expect(text).toContain("\tA 1 //one Wave { }\n");
		expect(text).not.toContain("B 2");
	});
});

describe("a block with a condition", () => {
	test("keeps its place and its condition", () => {
		const { mission } = opened(
			"WaveSchedule { Wave { Checkpoint Yes } Wave [$SIGSEGV] { WaitWhenDone 5 } }"
		);
		expect(mission.waves).toHaveLength(2);
		expect(exportPop(mission)).toContain("\tWave [$SIGSEGV]\n\t{\n");
	});
});

describe("a file the game reads in spite of a slip", () => {
	test("a bracket that is missing at the end", () => {
		const { mended, mission } = opened(
			"WaveSchedule\n{\n\tWave\n\t{\n\t\tWaveSpawn { TotalCount 3 }\n\t}\n"
		);
		expect(mission.waves[0]?.spawns[0]?.totalCount).toBe("3");
		expect(mended).toHaveLength(1);
		expect(mended[0]).toStartWith("A } is missing: the WaveSchedule block");
	});

	test("a key without a value", () => {
		const { mended, mission } = opened(
			"WaveSchedule\n{\n\tWave\n\t{\n\t\tWaitWhenDone 5\n\t\tSound\n\t}\n}\n"
		);
		expect(mission.waves[0]?.waitWhenDone).toBe("5");
		expect(mended).toEqual([
			'Line 6: "Sound" has no value. The game skips it, so it is left out.',
		]);
	});

	test("a bracket too many, and what stands after it", () => {
		const { mended, mission } = opened(
			"WaveSchedule { Wave { } }\n}\nWave { Checkpoint Yes }\n"
		);
		expect(mission.waves).toHaveLength(1);
		expect(mended).toHaveLength(1);
		expect(mended[0]).toStartWith("Line 2: } closes nothing");
	});

	test("a second block is named, not dropped in silence", () => {
		const { mended } = opened("WaveSchedule { Wave { } }\nWave { }\n");
		expect(mended).toHaveLength(1);
		expect(mended[0]).toContain("Left out after it: Wave.");
	});

	test("typed keys still say what is wrong with them", () => {
		expect(parseKv("Root { Key 1").ok).toBe(false);
		expect(parseKv("Key 1 }").ok).toBe(false);
		expect(parseKv("Root { Key }").ok).toBe(false);
	});
});

describe("the map in a file name", () => {
	const mapOf = (fileName: string) => {
		const read = importPop("WaveSchedule { }", {
			fileName,
			map: "mvm_decoy",
			maps: ["mvm_akure", "mvm_akure_rc2a"],
		});
		return read.ok ? [read.mission.map, read.mission.name] : null;
	};

	test("is the longest one that fits", () => {
		expect(mapOf("mvm_akure_rc2a_adv_dusk.pop")).toEqual([
			"mvm_akure_rc2a",
			"adv_dusk",
		]);
		expect(mapOf("mvm_nowhere_hard.pop")).toEqual([
			"mvm_decoy",
			"mvm_nowhere_hard",
		]);
	});
});
