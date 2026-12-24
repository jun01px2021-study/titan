import { describe, expect, test } from "bun:test";

import { lookOf, withLook } from "./cosmetics";
import type { KvNode } from "./keyvalues";
import {
	type Bot,
	type Mission,
	newMission,
	newMissionEntry,
	newWave,
	newWaveSpawn,
	type Spawner,
} from "./mission";
import { exportPop, spawnerNodes } from "./pop-export";
import { importPop, readSpawner } from "./pop-import";
import { botsOf } from "./robot-list";
import { classBot } from "./robot-picks";
import { groupOf } from "./squad";

const MAP = "mvm_decoy";
const HAT = "Team Captain";
const LOOK = { effect: 13, paint: 0xb8_38_3b, style: 1 };
const EXTRA: KvNode[] = [
	{
		key: "ItemColor",
		value: [
			{ key: "ItemName", value: HAT },
			{ key: "Red", value: "10" },
			{ key: "Green", value: "20" },
			{ key: "Blue", value: "30" },
		],
	},
	{ key: "UseCustomModel", value: "models/bots/a.mdl" },
];

const dressed = (): Bot => ({
	...classBot("Soldier"),
	extra: EXTRA,
	itemAttributes: withLook(
		[
			{
				attributes: [{ id: "a", name: "damage bonus", value: "2" }],
				id: "b",
				item: "The Direct Hit",
			},
		],
		HAT,
		LOOK
	),
	items: ["The Direct Hit", HAT],
	scale: "1.9",
});

const spawnOf = (spawner: Spawner) => ({
	...newWaveSpawn(),
	spawner,
	where: ["spawnbot"],
});

/** The dressed robot in a wave, a squad, a support mission and a template. */
const mission = (): Mission => ({
	...newMission(),
	map: MAP,
	missions: [{ ...newMissionEntry(), spawner: dressed(), where: ["spawnbot"] }],
	// Its custom model and item colour do.
	needsRafmod: true,
	templates: [
		{
			key: "Dressed",
			value: spawnerNodes(dressed()).flatMap(({ value }) =>
				typeof value === "string" ? [] : value
			),
		},
	],
	waves: [
		{
			...newWave(),
			spawns: [spawnOf(dressed()), spawnOf(groupOf(dressed(), "Squad"))],
		},
	],
});

function readBack(text: string): Mission {
	const read = importPop(text, { map: MAP });
	if (!read.ok) {
		throw new Error("the file did not read back");
	}
	return read.mission;
}

/** Every robot of the mission, wherever it stands. */
function everyBot({ missions, templates, waves }: Mission): Bot[] {
	return [
		...waves.flatMap(({ spawns }) => spawns).map(({ spawner }) => spawner),
		...missions.map(({ spawner }) => spawner),
		...templates.map((node) => readSpawner({ ...node, key: "TFBot" })),
	].flatMap(botsOf);
}

describe("cosmetics in a .pop file", () => {
	test("are written as the game reads them", () => {
		const text = exportPop(mission());
		for (const name of [
			"set item tint RGB",
			"set item tint RGB 2",
			"attach particle effect",
			"item style override",
		]) {
			// In the wave, the squad, the support mission and the template.
			expect(text.split(`"${name}"`)).toHaveLength(5);
		}
	});

	test("read back the same everywhere", () => {
		const text = exportPop(mission());
		const back = readBack(text);
		expect(exportPop(back)).toBe(text);
		const bots = everyBot(back);
		expect(bots).toHaveLength(4);
		for (const bot of bots) {
			expect(bot).toMatchObject({
				extra: EXTRA,
				items: ["The Direct Hit", HAT],
				kind: "bot",
				scale: "1.9",
			});
			const { itemAttributes } = bot;
			expect(lookOf(itemAttributes, HAT)).toEqual({
				effect: 13,
				paint: 0x58_85_a2,
				style: 1,
			});
			expect(itemAttributes[0]?.attributes[0]?.value).toBe("2");
		}
	});
});
