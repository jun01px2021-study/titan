// Every file a played MvM mission names ships somewhere (titantf/titan#805). `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { mapOfPopfile, readMaps } from "./gen-missions";
import {
	ADDITIONS_PATH,
	ASSETS_PATH,
	allMissionAssets,
	isMissing,
	isShipsIn,
	missionAssets,
	modelPath,
	parsePopfile,
	readAdditions,
	readAssetRows,
	soundPath,
} from "./mvm-assets";

const ROOT = join(import.meta.dir, "..", "..");
const read = (rel: string) => readFileSync(join(ROOT, rel), "utf8");
const BLOB_SHA = /^[0-9a-f]{40}$/u;
/** What setup-mvm-additions.sh installs; other lines it skips. */
const ADDED_FILE =
	/^(materials|models|particles|sound)\/[a-z0-9_./-]+\.[a-z0-9]+$/u;
const SOURCE = /^(release:content-[\w.-]+|[\w.-]+\/[\w.-]+@[0-9a-f]{40})$/u;

const BASE = `WaveSchedule
{
	Templates
	{
		T_Used { Class Soldier ClassIcon "base_icon" Template T_Nested }
		T_Nested { "custom projectile model" "models/custom/rocket.mdl" }
		T_Unused { ClassIcon unused_icon }
	}
}`;
const MISSION = `#base robot_giant.pop
#base robot_test.pop
// ClassIcon commented_out
WaveSchedule
{
	Templates { T_Own { ClassIcon own_template } T_Idle { ClassIcon idle } }
	Wave
	{
		WaveSpawn
		{
			FirstSpawnWarningSound ")mvm/custom//Alarm.WAV"
			DoneWarningSound "Announcer.IncomingMob"
			TFBot { Template T_Used }
			TFBot { Template T_Own }
			Tank { ClassIcon Tank_Blue } // a comment
		}
	}
}`;
const reader = (name: string) =>
	({ "mission.pop": MISSION, "robot_test.pop": BASE })[name] ?? null;

describe("popfile reading (#805)", () => {
	test("keeps repeated keys in order and skips comments and #base", () => {
		const nodes = parsePopfile('#base a.pop\nA 1 // x\nA "2"\nB { C "d" }');
		expect(nodes).toEqual([
			{ key: "A", value: "1" },
			{ key: "A", value: "2" },
			{ children: [{ key: "C", value: "d" }], key: "B" },
		]);
	});

	test("normalises sound and model paths", () => {
		expect(soundPath(")mvm//Alarm.WAV")).toBe("sound/mvm/alarm.wav");
		expect(soundPath("=45|syrup/crab.wav")).toBe("sound/syrup/crab.wav");
		expect(soundPath("Announcer.IncomingMob")).toBeNull();
		expect(modelPath("props_badlands/rock.mdl")).toBe(
			"models/props_badlands/rock.mdl"
		);
	});

	test("a mission needs its own files and those of the templates it uses", () => {
		expect([...missionAssets("mission.pop", reader)].sort()).toEqual([
			"materials/hud/leaderboard_class_base_icon.vmt",
			"materials/hud/leaderboard_class_own_template.vmt",
			"materials/hud/leaderboard_class_tank_blue.vmt",
			"models/custom/rocket.mdl",
			"sound/mvm/custom/alarm.wav",
		]);
	});
});

describe("mission-assets.txt: every file a mission names ships (#805)", () => {
	const rows = readAssetRows(read(ASSETS_PATH));
	const listed = new Map(rows.map((row) => [row.path, row.where]));
	const needed = allMissionAssets(ROOT);
	const additions = readAdditions(read(ADDITIONS_PATH));

	test("lists every file the played missions name (run scripts/game/mvm-assets-gen.ts)", () => {
		const unlisted = [...needed.keys()]
			.filter((path) => !listed.has(path))
			.map((path) => `${path} (${[...(needed.get(path) ?? [])].join(", ")})`);
		expect(unlisted).toEqual([]);
	});

	test("lists nothing a mission no longer names, each file once", () => {
		expect(rows.map((r) => r.path).filter((p) => !needed.has(p))).toEqual([]);
		expect(listed.size).toBe(rows.length);
	});

	test("says where each file comes from, or why it is missing", () => {
		const bad = rows.filter(
			(r) =>
				!(isShipsIn(r.where) || (isMissing(r.where) && r.where.length > 12))
		);
		expect(bad).toEqual([]);
	});

	test("fastdl files are in mode-mvm-additions.txt, well formed", () => {
		const added = new Set(additions.map((a) => a.path));
		const next = rows.filter((r) => r.where === "fastdl");
		expect(next.filter((r) => !added.has(r.path))).toEqual([]);
		expect(added.size).toBe(additions.length);
		for (const add of additions) {
			expect(add.sha).toMatch(BLOB_SHA);
			expect(add.source).toMatch(SOURCE);
			expect(add.bytes).toBeGreaterThan(0);
			expect(add.path).toMatch(ADDED_FILE);
		}
	});

	test("potato-memes files download on every map whose missions name them", () => {
		const maps = readMaps(ROOT);
		const content = new Set(
			read("game/custom/mvm/potato-memes/content.txt")
				.split("\n")
				.filter((line) => line && !line.startsWith("#"))
				.map((line) => {
					const cells = line.split("\t");
					return `${cells[0]?.toLowerCase()}\t${cells[4]?.toLowerCase()}`;
				})
		);
		const absent: string[] = [];
		for (const row of rows.filter((r) => r.where === "potato-memes")) {
			for (const mission of needed.get(row.path) ?? []) {
				const map = mapOfPopfile(maps, mission)?.toLowerCase();
				if (!content.has(`${map}\t${row.path}`)) {
					absent.push(`${row.path} (${mission})`);
				}
			}
		}
		expect(absent).toEqual([]);
	});
});
