import { describe, expect, test } from "bun:test";
import { search } from "@hype/contracts/mvm/catalog/search";

import { hudIconFace } from "../hud-icons";
import { type Mission, newMission, newMissionEntry } from "../mission";
import { templateFace, templateKind } from "../templates";
import { listedMap, nameId, plainName, readLine } from "./entry";
import { indexNames, withOwn } from "./join";
import { type ListKind, loadNames } from "./lists";
import { classOfTarget, ownNames } from "./own";

const PLACE = { bases: [], map: "mvm_decoy" };
/** What each list must have, as TF2 and Valve's missions write it. */
const KNOWN: Readonly<Record<Exclude<ListKind, "path" | "template">, string>> =
	{
		entity: "!activator",
		entityClass: "logic_relay",
		icon: "soldier_crit",
		input: "Trigger",
		particle: "rockettrail",
		sound: "MVM.TankEnd",
		model: "models/bots/boss_bot/boss_tank.mdl",
		spawnpoint: "spawnbot",
		tag: "bot_giant",
		weaponClass: "tf_weapon_minigun",
	};

const MISSION: Mission = {
	...newMission(),
	extra: [
		{
			key: "PointTemplates",
			value: [
				{
					key: "Gate",
					value: [
						{
							key: "func_door",
							value: [{ key: "targetname", value: "Gate_Door" }],
						},
					],
				},
			],
		},
	],
	missions: [{ ...newMissionEntry(), where: ["spawnbot_roof"] }],
	templates: [
		{
			key: "T_Boss",
			value: [
				{ key: "Class", value: "Soldier" },
				{ key: "Attributes", value: "MiniBoss" },
			],
		},
		{ key: "T_Tank", value: [{ key: "Speed", value: "75" }] },
		{ key: "T_Squad", value: [{ key: "TotalCount", value: "4" }] },
	],
};

describe("lists of names", () => {
	for (const [kind, name] of Object.entries(KNOWN)) {
		test(`${kind} has ${name} once, and rows that can be drawn`, async () => {
			const entries = await loadNames(kind as ListKind, PLACE);
			const names = entries.map((entry) => entry.name);
			expect(names.filter((other) => other === name)).toHaveLength(1);
			expect(new Set(names).size).toBe(names.length);
			expect(entries.every(({ label }) => label !== "")).toBe(true);
			expect(names.some((other) => other.startsWith("+"))).toBe(false);
		});
	}

	test("orders say which objects take them", async () => {
		const orders = await loadNames("input", PLACE);
		const trigger = orders.find(({ name }) => name === "Trigger");
		expect(trigger?.classes).toContain("logic_relay");
	});

	test("map objects only Rafmod has are marked", async () => {
		const objects = await loadNames("entityClass", PLACE);
		const added = objects.filter(({ rafmod }) => rafmod);
		expect(added.map(({ name }) => name)).toContain("$weapon_spawner");
		expect(added.every(({ name }) => name.startsWith("$"))).toBe(true);
		expect(objects.filter(({ name }) => name.startsWith("$"))).toEqual(added);
	});

	test("a map without a list has no spawn points to offer", async () => {
		expect(
			await loadNames("spawnpoint", { bases: [], map: "mvm_nowhere" })
		).toEqual([]);
	});
});

describe("reading a list", () => {
	test("a + marks a used name", () => {
		expect(readLine("+a_b c")).toEqual([
			{ label: "A b", name: "a_b", used: true },
			{ label: "C", name: "c", used: false },
		]);
		expect(plainName("models/props/BigTree.mdl")).toBe("Big tree");
	});

	test("a sound is known with the marks of how it plays", () => {
		expect(nameId("#*Music\\Boss.wav", true)).toBe("music/boss.wav");
		expect(nameId("!Activator")).toBe("!activator");
		expect(plainName("Weapon.Hit")).toBe("Weapon hit");
	});

	test("another version of a map stands in for it", () => {
		const maps = ["mvm_akure_rc2a", "mvm_alps"];
		expect(listedMap("MVM_Alps", maps)).toBe("mvm_alps");
		expect(listedMap("mvm_akure_rc3", maps)).toBe("mvm_akure_rc2a");
		expect(listedMap("mvm_other", maps)).toBeNull();
		expect(listedMap("", maps)).toBeNull();
	});
});

describe("the mission's own names", () => {
	test("templates, blocks and names in use", () => {
		expect([...ownNames(MISSION, "template").defined]).toEqual([
			"t_boss",
			"t_tank",
			"t_squad",
		]);
		expect(ownNames(MISSION, "pointTemplate").entries[0]?.name).toBe("Gate");
		expect(ownNames(MISSION, "entity").defined.has("gate_door")).toBe(true);
		const where = ownNames(MISSION, "spawnpoint");
		expect(where.entries.map(({ name }) => name)).toContain("spawnbot_roof");
		expect(where.defined.size).toBe(0);
	});

	test("sounds and effects in use, but no flags", () => {
		const extra = [
			{ key: "FireSound", value: "vo/yell.mp3" },
			{ key: "NoIdleSound", value: "1" },
			{
				key: "OverrideParticles",
				value: [{ key: "rockettrail", value: "my_trail" }],
			},
		];
		const names = (kind: "particle" | "sound") =>
			ownNames({ ...newMission(), extra }, kind).entries.map(
				({ name }) => name
			);
		expect(names("sound")).toEqual(["vo/yell.mp3"]);
		expect(names("particle")).toEqual(["my_trail"]);
	});

	test("they join the list once", () => {
		const list = indexNames([
			{ group: "spawn", label: "Spawnbot", name: "spawnbot" },
		]);
		const own = [
			{ group: "spawn", label: "Spawnbot", name: "Spawnbot", own: true },
			{ group: "spawn", label: "Roof", name: "roof", own: true },
		];
		const joined = withOwn(list, own);
		expect(joined.entries.map(({ item }) => item.name)).toEqual([
			"roof",
			"spawnbot",
		]);
		expect(search(joined, "roof")).toHaveLength(1);
	});

	test("the class of a target", () => {
		expect(classOfTarget(MISSION, "gate_door")).toBe("func_door");
		expect(classOfTarget(MISSION, "wave_start_relay")).toBe("logic_relay");
		expect(classOfTarget(MISSION, "thing")).toBe("");
	});
});

test("a template shows as what it sets up", () => {
	expect(MISSION.templates.map(templateKind)).toEqual([
		"bot",
		"tank",
		"waveSpawn",
	]);
	const [boss] = MISSION.templates;
	expect(boss && templateFace(boss, MISSION.templates)).toEqual({
		giant: true,
		label: "T_Boss",
		look: "soldier",
	});
});

test("an icon TF2 does not have shows the class it names", () => {
	expect(hudIconFace("soldier_burst_giant_lite")).toEqual({
		giant: true,
		look: "soldier",
	});
	expect(hudIconFace("soldier_buff_giant").icon).toBe("soldier_buff");
	expect(hudIconFace("tank_red").look).toBe("tank");
	expect(hudIconFace("scout").giant).toBe(false);
});
