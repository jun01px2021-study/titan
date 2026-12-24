// The shared player contract rules (packages/contracts player-contract-rules)
// agree with the game contract and the plugin: the class list and progress
// caps are the LawFilter's and the counters', every allowlisted code has the
// class the plugin counts it with, and no excluded code slipped in (dead and
// dynamic codes from law.inc, contract and challenge meta codes, money and
// time codes). Also the fee math, the goal ranges, the text cleaning and the
// blocklist. Pure: no database.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { GAME_MODE_PLAYER_LAW } from "@hype/contracts/game-mode-objectives.generated";
import {
	PLAYER_CONTRACT_LIMITS as L,
	PLAYER_CONTRACT_CLASSES,
	PLAYER_CONTRACT_GOALS,
	PLAYER_CONTRACT_LAW,
	PLAYER_CONTRACT_LAW_CODES,
	PLAYER_CONTRACT_PACE_IDS,
	PLAYER_CONTRACT_PACES,
	playerContractBonusCents,
	playerContractCost,
	playerContractGoalRange,
	playerContractPaceRange,
	playerContractTakesPace,
	playerContractTaskName,
} from "@hype/contracts/player-contracts";
import { findBlockedWord } from "@hype/contracts/text-blocklist";
import {
	LAW_PROGRESS_CAPS,
	lawModuleClass,
	lawStateAccept,
	newLawGateState,
	TF_CLASSES,
} from "@hype/game-contract";

import { taskFilter } from "./law";
import { nextTaskStarts, taskWaits } from "./targets";
import {
	authorDisplayName,
	cleanContractText,
	plainContractText,
} from "./text";

const LAW_INC = join(
	import.meta.dir,
	"../../../../../game/tf/addons/sourcemod/scripting/include/titan/law/codes.inc"
);

const DEFINE_RE = /#define LAW_\w+ "([a-z0-9_]+)"/g;
const DEAD_RE = /\/\/ law-(?:dead|dynamic): (.*)/g;
const SPACES = /\s+/;
/** Contract, quest, mission, bounty and idle codes: never allowlisted. */
const META_RE =
	/^(finish_job|take_job|complete_|claim_bounty|place_bounty|internal_|collect_|pickup_|play_|win_)/;

describe("player contract rules", () => {
	test("classes and caps match the game contract", () => {
		expect([...PLAYER_CONTRACT_CLASSES].sort()).toEqual([...TF_CLASSES].sort());
		expect(PLAYER_CONTRACT_GOALS.count.perMinute).toBe(LAW_PROGRESS_CAPS.count);
		expect(PLAYER_CONTRACT_GOALS.amount.perMinute).toBe(
			LAW_PROGRESS_CAPS.magnitude
		);
		expect(PLAYER_CONTRACT_GOALS.count.min).toBe(10);
		expect(PLAYER_CONTRACT_GOALS.amount.min).toBe(2000);
	});

	test("every allowlisted code is fired by the plugin with its class, none excluded", () => {
		const inc = readFileSync(LAW_INC, "utf8");
		const fired = new Set([...inc.matchAll(DEFINE_RE)].map((m) => m[1]));
		const dead = new Set(
			[...inc.matchAll(DEAD_RE)].flatMap((m) =>
				(m[1] ?? "").trim().split(SPACES)
			)
		);
		expect(dead.has("spend_credits")).toBe(true);
		for (const code of PLAYER_CONTRACT_LAW_CODES) {
			// Mode objectives come from titan-modes and configs/titan/modes
			// (scripts/game/gen-modes.test.ts), not from codes.inc.
			expect(fired.has(code) || code in GAME_MODE_PLAYER_LAW).toBe(true);
			expect(dead.has(code)).toBe(false);
			expect(META_RE.test(code)).toBe(false);
		}
		for (const code of [
			"spend_credits",
			"play_time",
			"xp",
			"gem",
			"distance",
		]) {
			expect(PLAYER_CONTRACT_LAW_CODES as readonly string[]).not.toContain(
				code
			);
		}
		for (const code of PLAYER_CONTRACT_LAW_CODES) {
			expect(PLAYER_CONTRACT_LAW[code].class).toBe(lawModuleClass(code));
		}
	});

	test("the pool and its fee hold every bonus of every slot", () => {
		const bonusCents = playerContractBonusCents([
			{},
			{ bonus: true },
			{ bonus: true, bonusCents: 500 },
			{ bonus: true, bonusCents: 300 },
			{ bonusCents: 900 },
		]);
		expect(bonusCents).toBe(800);
		expect(playerContractCost(2000, 3, bonusCents)).toEqual({
			feeCents: 840,
			poolCents: 8400,
			totalCents: 9240,
		});
		expect(playerContractCost(2000, 3, 0)).toEqual(playerContractCost(2000, 3));
	});

	test("fee is 10% of the pool, at least $1; goal ranges follow the run limit", () => {
		expect(playerContractCost(100, 1)).toEqual({
			feeCents: 100,
			poolCents: 100,
			totalCents: 200,
		});
		expect(playerContractCost(2000, 3)).toEqual({
			feeCents: 600,
			poolCents: 6000,
			totalCents: 6600,
		});
		expect(playerContractCost(L.rewardMaxCents, 10).feeCents).toBe(100_000);
		expect(playerContractGoalRange("count", 1)).toEqual({ max: 7200, min: 10 });
		expect(playerContractGoalRange("count", 72)).toEqual({
			max: 10_000,
			min: 10,
		});
		expect(playerContractGoalRange("amount", 24)).toEqual({
			max: 1_000_000,
			min: 2000,
		});
	});

	test("task filters only carry class, team, map and gamemode", () => {
		const t = {
			classes: ["soldier", "demoman"] as ("soldier" | "demoman")[],
			code: "kill" as const,
			gamemodes: ["Deathmatch"],
			goal: 25,
			maps: ["pl_upward"],
			teams: ["red"] as "red"[],
		};
		expect(taskFilter(t)).toEqual({
			gamemodes: { any: ["deathmatch"] },
			maps: {
				any: [{ caseSensitive: false, match: "exact", pattern: "pl_upward" }],
			},
			self: { classes: ["soldier", "demoman"], teams: ["red"] },
			v: 1,
		});
		expect(playerContractTaskName(0, t)).toBe(
			"1. Kills as Soldier or Demoman on RED in pl_upward (Deathmatch)"
		);
	});

	test("a pace is a streak or a timer the plugin counts once for every N", () => {
		const t = {
			classes: ["soldier"] as "soldier"[],
			code: "kill" as const,
			gamemodes: [],
			goal: 10,
			maps: [],
			teams: [],
		};
		const life = { ...t, pace: { count: 5, within: "life" as const } };
		expect(taskFilter(life)).toEqual({
			self: { classes: ["soldier"] },
			streak: { kind: "onelife", max: 4 },
			v: 1,
		});
		expect(playerContractTaskName(0, life)).toBe(
			"1. 5 Kills in one life as Soldier"
		);
		expect(
			taskFilter({ ...t, pace: { count: 3, within: "round" } }).streak
		).toEqual({ kind: "oneround", max: 2 });
		expect(
			taskFilter({ ...t, pace: { count: 3, within: "s30" } }).timer
		).toEqual({ count: 2, seconds: 30 });

		// Ten kills in one life at 5 a time: the 5th and the 10th count.
		const state = newLawGateState();
		const counted = Array.from({ length: 10 }, (_, i) =>
			lawStateAccept({ streakMax: 4 }, state, 1, i, 0)
		);
		expect(counted.flatMap((ok, i) => (ok ? [i + 1] : []))).toEqual([5, 10]);
	});

	test("a task in order names the one it waits for, the first one never waits", () => {
		const t = {
			after: true,
			classes: [],
			code: "damage",
			gamemodes: [],
			maps: [],
			teams: [],
		};
		expect(playerContractTaskName(1, t)).toBe("2. After task 1: Damage");
		expect(playerContractTaskName(0, t)).toBe("1. Damage");
		const tasks = [
			{ data: {}, goal: 10 },
			{ data: { after: true }, goal: 5 },
			{ data: { after: true }, goal: 5 },
		];
		const waits = (progress: number[]) =>
			tasks.map((_, i) => taskWaits(tasks, i, progress));
		expect(waits([9, 0, 0])).toEqual([false, true, true]);
		expect(waits([10, 0, 0])).toEqual([false, false, true]);
		expect(waits([10, 5, 0])).toEqual([false, false, false]);
		expect(nextTaskStarts(tasks, [9, 0, 0])).toBe(false);
		expect(nextTaskStarts(tasks, [10, 0, 0])).toBe(true);
	});

	test("a pace is for counted things, and its goal leaves room for 20 tries each", () => {
		expect(playerContractTakesPace("kill")).toBe(true);
		expect(playerContractTakesPace("damage")).toBe(false);
		expect(playerContractPaceRange({ max: 10_000, min: 10 }, 5)).toEqual({
			max: 100,
			min: 2,
		});
		expect(playerContractPaceRange({ max: 10_000, min: 10 }, 25)).toEqual({
			max: 20,
			min: 1,
		});
		// No pace is faster than one a second or than the server lets count.
		for (const id of PLAYER_CONTRACT_PACE_IDS) {
			const { max, seconds } = PLAYER_CONTRACT_PACES[id];
			if (seconds > 0) {
				expect(max).toBeLessThanOrEqual(seconds);
				expect(max / seconds).toBeLessThanOrEqual(
					PLAYER_CONTRACT_GOALS.count.perMinute / 60
				);
			}
		}
	});
});

describe("text", () => {
	test("tags, links and markup are stripped", () => {
		expect(plainContractText("**Big** [click](https://x.io) <i>now</i>")).toBe(
			"Big click now"
		);
		expect(plainContractText("Tom & Jerry visit www.evil.ru today")).toBe(
			"Tom & Jerry visit today"
		);
		expect(() => cleanContractText({ description: "", name: "ab" })).toThrow();
		expect(() =>
			cleanContractText({ description: "x".repeat(301), name: "Fine name" })
		).toThrow();
	});

	test("the blocklist catches slurs and look-alikes, not ordinary words", () => {
		for (const bad of [
			"n i g g e r",
			"F4GG0T",
			"kys",
			"kill yourself",
			"r3tarded",
			"Sieg Heil",
		]) {
			expect(findBlockedWord(bad)).not.toBeNull();
		}
		for (const ok of [
			"Scunthorpe",
			"therapist",
			"Spice up the class",
			"Rocket Practice",
			"skyscraper",
			"Snipers only",
		]) {
			expect(findBlockedWord(ok)).toBeNull();
		}
	});

	test("an author never passes for a staff contract giver", () => {
		expect(authorDisplayName("Saxton Hale")).toBe("Saxton Hale (player)");
		expect(authorDisplayName("<b>Bob</b>")).toBe("Bob");
		expect(authorDisplayName("")).toBe("Player");
	});
});
