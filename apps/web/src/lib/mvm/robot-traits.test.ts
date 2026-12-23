import { describe, expect, test } from "bun:test";

import type { KvNode } from "./keyvalues";
import { type Bot, newBot, newTank, newWaveSpawn } from "./mission";
import { fullRobot, squadTraits, traitsOf } from "./robot-traits";
import { groupOf } from "./squad";

const robot = (patch: Partial<Bot>): Bot => ({ ...newBot(), ...patch });

const labels = (bot: Bot, templates: readonly KvNode[] = []) =>
	traitsOf(bot, templates).traits.map(({ label }) => label);

describe("a robot's traits", () => {
	test("a plain robot has none", () => {
		expect(traitsOf(newBot())).toEqual({ rafmod: [], traits: [] });
		expect(traitsOf(null)).toEqual({ rafmod: [], traits: [] });
	});

	test("come from its flags, size, limit and attributes", () => {
		const bot = robot({
			attributes: ["AlwaysCrit", "FireImmune", "IgnoreFlag", "AutoJump"],
			characterAttributes: [
				{ id: "a", name: "dmg taken from bullets reduced", value: "0.6" },
			],
			scale: "1.75",
			weaponRestrictions: "MeleeOnly",
		});
		expect(labels(bot)).toEqual([
			"Giant",
			"Always crits",
			"Resists bullet damage",
			"Immune to fire",
			"Melee only",
			"Leaves the bomb alone",
			"Keeps jumping",
		]);
		expect(
			traitsOf(bot).traits.find(({ group }) => group === "bullet")?.tip
		).toBe("Takes 40% less bullet damage.");
	});

	test("come from the mission's own template too", () => {
		const templates: KvNode[] = [
			{
				key: "Boss",
				value: [
					{ key: "Template", value: "Boss" },
					{ key: "Attributes", value: "MiniBoss" },
					{ key: "Attributes", value: "UseBossHealthBar" },
					{ key: "Health", value: "9000" },
				],
			},
		];
		const bot = robot({ health: "500", template: "boss" });
		expect(labels(bot, templates)).toEqual(["Giant", "Boss health bar"]);
		expect(fullRobot(bot, templates)).toMatchObject({
			botClass: "Scout",
			health: "500",
			id: bot.id,
		});
	});

	test("name the Rafmod settings it uses", () => {
		const extra: KvNode[] = [
			{ key: "UseHumanModel", value: "1" },
			{ key: "WeaponRestrictions", value: "PDAOnly" },
			{ key: "Tag", value: "guard" },
			{ key: "NoSuchKey", value: "1" },
		];
		const sum = traitsOf(robot({ extra }));
		expect(sum.rafmod).toHaveLength(2);
		expect(sum.traits.map(({ label }) => label)).toEqual(["PDA only"]);
		expect(traitsOf(newTank()).rafmod).toEqual([]);
	});
});

describe("a squad's traits", () => {
	test("say how many of its robots have one", () => {
		const group = groupOf(robot({ attributes: ["AlwaysCrit"] }), "Squad");
		const [first] = group.node.value;
		if (!(first && typeof first !== "string")) {
			throw new Error("A group holds its robot");
		}
		const pair = {
			...group,
			node: {
				key: "Squad",
				value: [first, { key: "TFBot", value: [] }],
			},
		};
		const sum = squadTraits({ ...newWaveSpawn(), spawner: pair });
		expect(sum.traits.map(({ tip }) => tip)).toEqual([
			"1 of 2 robots. Every shot is a crit.",
		]);
	});

	test("count the squad's own Rafmod settings", () => {
		const extra: KvNode[] = [
			{ key: "PointTemplate", value: [{ key: "Name", value: "gate" }] },
		];
		const sum = squadTraits({ ...newWaveSpawn(), extra, spawner: newBot() });
		expect(sum.rafmod).toHaveLength(1);
	});
});
