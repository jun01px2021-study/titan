// The files a mission names with `#base`, made part of it (#919).
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { childText, type KvNode } from "./keyvalues";
import type { Mission } from "./mission";
import { baseName, isShippedBase, pickMission } from "./pop-bases";
import { exportPop } from "./pop-export";
import { importPop } from "./pop-import";

const GIANT = `WaveSchedule { Templates {
	T_Giant { Health 3000 Name "Giant" }
	T_Plain { Health 200 }
} }`;

const files = (texts: Record<string, string>) =>
	new Map(Object.entries({ "robot_giant.pop": GIANT, ...texts }));

function open(pop: string, texts: Record<string, string> = {}) {
	const result = importPop(pop, { files: files(texts), map: "mvm_decoy" });
	if (!result.ok) {
		throw new Error(result.error);
	}
	return result;
}

const keys = (nodes: readonly KvNode[]) => nodes.map(({ key }) => key);

function template(from: Mission, name: string): KvNode[] {
	const found = from.templates.find(({ key }) => key === name)?.value;
	return Array.isArray(found) ? found : [];
}

/** A mission that sends these templates. */
const mission = (bases: string[], templates: string[], own = "") =>
	`${bases.map((base) => `#base ${base}`).join("\n")}
	WaveSchedule {
		Templates { ${own} }
		Wave { WaveSpawn { Squad {
			${templates.map((name) => `TFBot { Template ${name} }`).join("\n")}
		} } }
	}`;

describe("base files", () => {
	test("a file's robots become part of the mission", () => {
		const opened = open(
			mission(["robot_giant.pop", "Robot_Mine.pop"], ["T_Mine", "T_Giant"]),
			{
				"robot_mine.pop": `// by its maker
				WaveSchedule { Templates { T_Mine { Health 5 } } }`,
			}
		);
		expect(keys(opened.mission.templates)).toEqual(["T_Mine"]);
		expect(opened.mission.bases).toEqual(["robot_giant.pop"]);
		expect(opened.missing).toEqual([]);
		expect(opened.mended).toEqual(["Templates added from robot_mine.pop: 1."]);
		expect(exportPop(opened.mission)).toContain("// by its maker");
	});

	test("only the robots the mission uses, with those they build on", () => {
		const opened = open(mission(["mine.pop"], ["t_top"]), {
			"mine.pop": `WaveSchedule { Templates {
				T_Top { Template T_Under }
				T_Under { Health 5 }
				T_Unused { Health 6 }
			} }`,
		});
		expect(keys(opened.mission.templates)).toEqual(["T_Top", "T_Under"]);
		expect(opened.mended[0]).toContain("does not use them: 1.");
	});

	test("the mission's own values win, a file only fills in the rest", () => {
		const opened = open(
			mission(["mine.pop"], ["T_Mine"], "T_Mine { Health 1 }"),
			{
				"mine.pop":
					"WaveSchedule { Templates { T_Mine { Health 5 Scale 2 } } }",
			}
		);
		const mine = template(opened.mission, "T_Mine");
		expect(childText(mine, "Health")).toBe("1");
		expect(childText(mine, "Scale")).toBe("2");
	});

	test("TF2's own robot wins over a later file's, not an earlier one's", () => {
		const text = "WaveSchedule { Templates { T_Giant { Health 5 Scale 2 } } }";
		const health = (bases: string[]) => {
			const opened = open(mission(bases, ["T_Giant"]), { "mine.pop": text });
			const giant = template(opened.mission, "T_Giant");
			expect(childText(giant, "Scale")).toBe("2");
			return childText(giant, "Health");
		};
		expect(health(["robot_giant.pop", "mine.pop"])).toBe("3000");
		expect(health(["mine.pop", "robot_giant.pop"])).toBe("5");
	});

	test("files that name files, and each other", () => {
		const opened = open(mission(["one.pop"], ["T_One", "T_Two"]), {
			"one.pop": `#base robot_giant.pop
				#base two.pop
				WaveSchedule { Templates { T_One { Health 1 } } }`,
			"two.pop": `#base one.pop
				WaveSchedule { Templates { T_Two { Health 2 } } }`,
		});
		expect(keys(opened.mission.templates)).toEqual(["T_One", "T_Two"]);
		expect(opened.mission.bases).toEqual(["robot_giant.pop"]);
	});

	test("a file that is not there is named and stays a #base line", () => {
		const alone = open(mission(["Robot_Mine.pop"], ["T_Mine"]));
		expect(alone.missing).toEqual(["robot_mine.pop"]);
		expect(alone.mission.bases).toEqual(["Robot_Mine.pop"]);
		const partly = open(mission(["one.pop", "two.pop"], ["T_One"]), {
			"one.pop": "WaveSchedule { Templates { T_One { Health 1 } } }",
		});
		expect(partly.missing).toEqual(["two.pop"]);
		expect(partly.mission.bases).toEqual(["two.pop"]);
	});

	test("a file that cannot be read says so and changes nothing", () => {
		const opened = open(mission(["robot_giant.pop", "bad.pop"], ["T_Giant"]), {
			"bad.pop": "{ }",
		});
		expect(opened.missing).toEqual(["bad.pop"]);
		expect(opened.mended[0]).toContain("bad.pop could not be read");
		expect(opened.mission.templates).toEqual([]);
	});

	test("a mission with TF2's files alone stays as it is", () => {
		const opened = open(mission(["robot_giant.pop"], ["T_Giant"]));
		expect(opened.mission.templates).toEqual([]);
		expect(opened.mission.bases).toEqual(["robot_giant.pop"]);
		expect(opened.mended).toEqual([]);
	});

	test("file names as the game finds them", () => {
		expect(baseName(" Population\\Robot_Mine.POP ")).toBe("robot_mine.pop");
		expect(isShippedBase("Robot_Gatebot.pop")).toBe(true);
		expect(isShippedBase("robot_click.pop")).toBe(false);
	});

	test("the mission among the files is the one no other names", () => {
		const own = mission(["mine.pop"], ["T_Mine"]);
		const mine = "WaveSchedule { Templates { } }";
		const pick = (texts: Record<string, string>) =>
			pickMission(new Map(Object.entries(texts)));
		expect(pick({ "mine.pop": mine, "mvm_x_y.pop": own })).toBe("mvm_x_y.pop");
		expect(pick({ "mvm_x_y.pop": own, "mvm_x_z.pop": own })).toBeNull();
	});
});

describe("the community's missions with files of their own", () => {
	const folder = join(
		import.meta.dir,
		"../../../../game/custom/mvm/population-community"
	);
	const names = readdirSync(folder).filter((name) => name.endsWith(".pop"));
	const read = (name: string) => readFileSync(join(folder, name), "utf8");
	const shared = new Map(
		names
			.filter((name) => !name.startsWith("mvm_"))
			.map((name) => [baseName(name), read(name)])
	);
	// One in eight, or the parsing takes the whole test's time.
	const missions = names.filter(
		(name, i) => i % 8 === 0 && name.startsWith("mvm_")
	);

	test("every file is found, and none but TF2's own stays named", () => {
		let merged = 0;
		for (const name of missions) {
			const pop = read(name);
			const alone = importPop(pop, { map: "mvm_decoy" });
			if (!alone.ok || alone.missing.length === 0) {
				continue;
			}
			const opened = importPop(pop, { files: shared, map: "mvm_decoy" });
			if (!opened.ok) {
				throw new Error(`${name}: ${opened.error}`);
			}
			merged += 1;
			expect([name, opened.missing]).toEqual([name, []]);
			expect(opened.mission.bases.filter((one) => !isShippedBase(one))).toEqual(
				[]
			);
			expect(opened.mission.waves.length).toBe(alone.mission.waves.length);
			const again = importPop(exportPop(opened.mission), { map: "mvm_decoy" });
			expect(again.ok && keys(again.mission.templates)).toEqual(
				keys(opened.mission.templates)
			);
		}
		expect(merged).toBeGreaterThan(10);
	});
});
