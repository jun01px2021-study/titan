import { describe, expect, test } from "bun:test";

import { nodesOf } from "./key-nodes";
import { type KvNode, parseKv } from "./keyvalues";
import { type Mission, newBot } from "./mission";
import { exportPop } from "./pop-export";
import { importPop } from "./pop-import";
import {
	freshName,
	newTemplate,
	renameTemplate,
	templateRobot,
	templateUses,
	withRobot,
} from "./template-edit";

const NEW_NAME = /T_Chief/g;
const POP = `WaveSchedule
{
	StartingCurrency	400
	Templates
	{
		T_Boss
		{
			health	5000
			Class	heavy
			Glow	1
			Attributes	MiniBoss
			Attributes	UseBossHealthBar
			ItemAttributes
			{
				ItemName	"TF_WEAPON_MINIGUN"
				"damage bonus"	2
			}
		}
		T_Child
		{
			Template	t_boss
			Name	"Small one"
		}
		T_Tank
		{
			Speed	60
			Health	9000
		}
	}
	PointTemplates
	{
		Gate
		{
			func_door
			{
				targetname	gate_door
			}
		}
	}
	Mission
	{
		Objective	Spy
		TFBot
		{
			Template	T_Boss
		}
	}
	Wave
	{
		WaveSpawn
		{
			TotalCount	2
			Squad
			{
				TFBot
				{
					Template	T_Boss
				}
				TFBot
				{
					Template	T_Child
				}
			}
		}
	}
}
`;

function read(text: string): Mission {
	const result = importPop(text, { map: "mvm_decoy" });
	if (!result.ok) {
		throw new Error(result.error);
	}
	return result.mission;
}

const mission = read(POP);
const template = (name: string): KvNode => {
	const found = mission.templates.find(({ key }) => key === name);
	if (!found) {
		throw new Error(name);
	}
	return found;
};

describe("a template's own fields", () => {
	test("change one key and keep the rest as written", () => {
		const boss = template("T_Boss");
		const robot = templateRobot(boss, "t");
		if (robot?.kind !== "bot") {
			throw new Error("not a robot");
		}
		const next = withRobot(boss, { ...robot, health: "6000" });
		expect(next.value).toEqual(
			nodesOf(boss).map((node) =>
				node.key === "health" ? { key: "Health", value: "6000" } : node
			)
		);
		expect(withRobot(boss, robot)).toEqual(boss);
	});

	test("read a tank by its keys", () => {
		const robot = templateRobot(template("T_Tank"), "t");
		expect(robot).toMatchObject({ health: "9000", kind: "tank", speed: "60" });
	});

	test("take a flag out and leave the others", () => {
		const boss = template("T_Boss");
		const robot = templateRobot(boss, "t");
		if (robot?.kind !== "bot") {
			throw new Error("not a robot");
		}
		const next = withRobot(boss, {
			...robot,
			attributes: ["UseBossHealthBar"],
		});
		expect(next.value).toEqual(
			nodesOf(boss).filter(({ value }) => value !== "MiniBoss")
		);
	});
});

describe("names", () => {
	test("a new template gets one that is free", () => {
		expect(freshName(["A"], "B")).toBe("B");
		expect(freshName(["A", "a_2"], "A")).toBe("A_3");
		const robot = { ...newBot(), template: "T_TFBot_Giant_Soldier" };
		const made = newTemplate(robot, []);
		expect(made.key).toBe("T_Giant_Soldier");
		expect(made.value).toContainEqual({
			key: "Template",
			value: "T_TFBot_Giant_Soldier",
		});
		expect(newTemplate(robot, [made.key]).key).toBe("T_Giant_Soldier_2");
	});

	test("every use counts, in groups and in other templates", () => {
		const uses = templateUses(mission);
		expect(uses.get("t_boss")).toBe(3);
		expect(uses.get("t_child")).toBe(1);
		expect(uses.get("t_tank")).toBeUndefined();
	});

	test("a new name goes everywhere the old one stood", () => {
		const text = exportPop(renameTemplate(mission, 0, "T_Chief"));
		expect(text.toLowerCase()).not.toContain("t_boss");
		expect(text.match(NEW_NAME)).toHaveLength(4);
		expect(templateUses(read(text)).get("t_chief")).toBe(3);
	});
});

test("a mission with templates comes out as it went in", () => {
	const text = exportPop(mission);
	expect(exportPop(read(text))).toBe(text);
	const nodesIn = parseKv(POP);
	const nodesOut = parseKv(text);
	if (!(nodesIn.ok && nodesOut.ok)) {
		throw new Error("not KeyValues");
	}
	const templatesOf = ([schedule]: readonly KvNode[]) =>
		nodesOf(schedule).filter(({ key }) => key === "Templates");
	expect(templatesOf(nodesOut.file.nodes)).toEqual(
		templatesOf(nodesIn.file.nodes)
	);
});
