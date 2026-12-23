import { describe, expect, test } from "bun:test";

import { controlOf, nodesOf, withText } from "./key-nodes";
import type { KvNode } from "./keyvalues";
import type { Mission, RawSpawner, WaveSpawn } from "./mission";
import {
	blockOf,
	isOtherSpawn,
	otherInfo,
	otherPicks,
	settingsOf,
	withSettings,
} from "./other-spawns";
import { exportPop } from "./pop-export";
import { importPop } from "./pop-import";
import { addNodes, partsOf, putNodes, setMember } from "./squad";

const POP = `WaveSchedule
{
	Wave
	{
		WaveSpawn
		{
			Name guns
			TotalCount 1
			SentryGun
			{
				Level 2
				MadeUpKey yes
			}
		}
		WaveSpawn
		{
			Name props
			FirstSpawnWarningSound "vo/warning.mp3"
			PointTemplate
			{
				Name crate
				Origin "0 0 10"
			}
			DoneWarningSound "vo/done.mp3"
		}
		WaveSpawn
		{
			Name boss
			HalloweenBoss
			{
				BossType HHH
				Health 4000
			}
		}
		WaveSpawn
		{
			Name crowd
			Mob
			{
				Count 5
				TFBot
				{
					Class Scout
				}
			}
		}
		WaveSpawn
		{
			Name nested
			RandomChoice
			{
				Shuffle 1
				Squad
				{
					FormationSize 90
					TFBot
					{
						Class Soldier
					}
				}
				TFBot
				{
					Class Pyro
				}
				SentryGun
				{
					Level 3
				}
			}
		}
	}
}
`;

function read(source: string): Mission {
	const result = importPop(source, { fileName: "mvm_decoy_test.pop", map: "" });
	if (!result.ok) {
		throw new Error(result.error);
	}
	return result.mission;
}

function spawnOf(mission: Mission, name: string): WaveSpawn {
	const spawn = mission.waves[0]?.spawns.find((entry) => entry.name === name);
	if (!spawn) {
		throw new Error(`No squad is called ${name}`);
	}
	return spawn;
}

function rawOf(mission: Mission, name: string): RawSpawner {
	const { spawner } = spawnOf(mission, name);
	if (spawner?.kind !== "raw") {
		throw new Error(`${name} is not a block`);
	}
	return spawner;
}

const withSpawn = (mission: Mission, next: WaveSpawn): Mission => ({
	...mission,
	waves: mission.waves.map((wave) => ({
		...wave,
		spawns: wave.spawns.map((old) => (old.id === next.id ? next : old)),
	})),
});

const lines = (text: string) => text.split("\n").map((line) => line.trim());

describe("sentry guns, templates, bosses and mobs", () => {
	test("an imported mission exports the same after each is shown", () => {
		const mission = read(POP);
		const text = exportPop(mission);
		for (const name of ["guns", "crowd", "nested"]) {
			partsOf(rawOf(mission, name));
		}
		expect(exportPop(mission)).toBe(text);
		expect(exportPop(read(text))).toBe(text);
	});

	test("putting back what was read changes nothing", () => {
		const mission = read(POP);
		const text = exportPop(mission);
		const raw = rawOf(mission, "nested");
		const same = partsOf(raw).reduce(
			(next, { at, robot }) => setMember(next, at, robot),
			raw
		);
		const props = spawnOf(mission, "props");
		const extra = withSettings(props.extra, settingsOf(props.extra));
		const back = withSpawn(
			withSpawn(mission, { ...spawnOf(mission, "nested"), spawner: same }),
			{ ...props, extra }
		);
		expect(exportPop(back)).toBe(text);
	});

	test("one changed setting changes one line", () => {
		const mission = read(POP);
		const raw = rawOf(mission, "guns");
		const value = withText(nodesOf(raw.node), "Level", "3");
		const next = withSpawn(mission, {
			...spawnOf(mission, "guns"),
			spawner: { ...raw, node: { ...raw.node, value } },
		});
		const before = lines(exportPop(mission));
		const changed = lines(exportPop(next)).filter(
			(line, i) => line !== before[i]
		);
		expect(changed).toEqual(["Level 3"]);
	});

	test("new settings leave the template where the file has it", () => {
		const { extra } = spawnOf(read(POP), "props");
		expect(settingsOf(extra).map(({ key }) => key)).toEqual([
			"FirstSpawnWarningSound",
			"DoneWarningSound",
		]);
		const added: KvNode = { key: "StartWaveWarningSound", value: "a.mp3" };
		const next = withSettings(extra, [...settingsOf(extra), added]);
		expect(next.map(({ key }) => key)).toEqual([
			"FirstSpawnWarningSound",
			"PointTemplate",
			"DoneWarningSound",
			"StartWaveWarningSound",
		]);
	});

	test("every known setting has a control", () => {
		const mission = read(POP);
		expect(controlOf("sentryGun", { key: "Level", value: "2" })).not.toBeNull();
		for (const name of ["guns", "crowd", "nested"]) {
			expect(blockOf(rawOf(mission, name))).not.toBe("");
		}
		for (const name of ["props", "boss"]) {
			const node = spawnOf(mission, name).extra.find(isOtherSpawn);
			const info = node && otherInfo("waveSpawn", node);
			expect(info?.type).toBe("block");
			for (const inner of nodesOf(node)) {
				expect(controlOf(info?.block ?? "", inner)).not.toBeNull();
			}
		}
	});
});

describe("groups", () => {
	test("show groups and guns inside them", () => {
		const parts = partsOf(rawOf(read(POP), "nested"));
		expect(parts.map(({ at, robot }) => [at, robot.kind])).toEqual([
			[1, "raw"],
			[2, "bot"],
			[3, "raw"],
		]);
	});

	test("take blocks after the last one, or in the place of one", () => {
		const raw = rawOf(read(POP), "crowd");
		const [gun] = otherPicks("waveSpawn", true);
		if (!gun) {
			throw new Error("A sentry gun can always be picked");
		}
		const more = addNodes(raw, [gun.start()]);
		expect(nodesOf(more.node).map(({ key }) => key)).toEqual([
			"Count",
			"TFBot",
			"SentryGun",
		]);
		expect(
			nodesOf(putNodes(raw, 1, [gun.start()]).node).map(({ key }) => key)
		).toEqual(["Count", "SentryGun"]);
	});
});

describe("what can be picked", () => {
	test("fits the block and starts with its main setting", () => {
		expect(otherPicks("waveSpawn", true).map(({ key }) => key)).toEqual([
			"SentryGun",
			"PointTemplate",
			"HalloweenBoss",
			"BotNPC",
		]);
		expect(otherPicks("mission", false).map(({ key }) => key)).toEqual([
			"PointTemplate",
			"HalloweenBoss",
			"BotNPC",
		]);
		expect(otherPicks("mob", true).map(({ key }) => key)).toEqual([
			"SentryGun",
		]);
		const boss = otherPicks("waveSpawn", true).find(
			({ key }) => key === "HalloweenBoss"
		);
		expect(boss?.start()).toEqual({
			key: "HalloweenBoss",
			value: [{ key: "BossType", value: "HHH" }],
		});
	});
});
