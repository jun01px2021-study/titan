// Every job of the pool, every guild contract and every goal an ended theme
// can bring (#853, #1411) can go up in game: its counter is a LAW code a titan
// plugin sends. Also what the pool must offer: enough jobs, for every class
// and every mode the servers run, with no job twice.
import { expect, test } from "bun:test";

import { THEME_GOALS } from "../../apps/server/src/services/challenges/theme-goals";
import {
	GUILD_JOBS,
	POOL_JOBS,
} from "../../apps/server/src/services/game/challenges-contracts/job-pool/index";
import { NEW_MACHINE_ATTACKS_JOBS } from "../../apps/server/src/services/game/challenges-contracts/job-pool/machine-attacks-jobs";
import type { JobSeed } from "../../apps/server/src/services/game/challenges-contracts/job-pool/seed-kit";
import { sent } from "./sent-law-codes";

const CLASSES = [
	"scout",
	"soldier",
	"pyro",
	"demoman",
	"heavy",
	"engineer",
	"medic",
	"sniper",
	"spy",
];
const ALL = [...POOL_JOBS, ...GUILD_JOBS];

/** One goal in one string: its counter, size, maps and rules. */
const goalOf = (t: JobSeed["tasks"][number]) =>
	[t.module, t.goal, t.map, t.parameters].join("|");

/** What a job asks for, in one string: two jobs must never share it. */
const goalsOf = (job: JobSeed) => job.tasks.map(goalOf).sort().join(" + ");

/** Entity classes of the weapons each class can hold, as titan-law reads them. */
const WEAPONS: Record<string, string> = {
	demoman:
		"bottle cannon grenadelauncher katana pipebomblauncher stickbomb sword",
	engineer:
		"drg_pomson robot_arm sentry_revenge shotgun_building_rescue shotgun_primary wrench",
	heavy: "fists minigun shotgun_hwg",
	medic: "bonesaw crossbow syringegun_medic",
	pyro: "breakable_sign fireaxe flamethrower flaregun flaregun_revenge rocketlauncher_fireball shotgun_pyro slap",
	scout:
		"bat bat_fish bat_giftwrap bat_wood cleaver handgun_scout_primary handgun_scout_secondary pep_brawler_blaster pistol_scout scattergun soda_popper",
	sniper:
		"charged_smg club compound_bow smg sniperrifle sniperrifle_classic sniperrifle_decap",
	soldier:
		"katana particle_cannon raygun rocketlauncher rocketlauncher_airstrike rocketlauncher_directhit shotgun_soldier shovel",
	spy: "knife revolver",
};

/** Counters that only go up in Mann vs. Machine (titan-law/mvm.sp, objective.sp). */
const MVM_ONLY = new Set([
	"collect_money",
	"damage_tank",
	"kill_bomb_carrier",
	"play_wave",
	"revive_player",
	"use_powerup",
]);
/** Counters that never go up there: a round of MvM is a wave (objective.sp). */
const NEVER_IN_MVM = new Set(["play_round", "win_round"]);
/** Rules that only a kill can meet. */
const KILL_ONLY_RULE = /^(?:killtype|onelife|weaponclass);/u;

/** Why the game could never finish this goal, or null. */
const impossible = (t: JobSeed["tasks"][number]): string | null => {
	const rules = (t.parameters ?? "").split(",");
	const mvm = t.map?.includes("mvm_") ?? false;
	if (MVM_ONLY.has(t.module) && !mvm) {
		return "counts in MvM only";
	}
	if (NEVER_IN_MVM.has(t.module) && mvm) {
		return "never counts in MvM";
	}
	if (t.module !== "kill" && rules.some((rule) => KILL_ONLY_RULE.test(rule))) {
		return "a weapon, kill type or streak rule needs a kill";
	}
	const cls = rules.find((rule) => rule.endsWith("!SELF"))?.split("!")[0];
	const held = (WEAPONS[cls ?? ""] ?? "").split(" ");
	const wrong = rules
		.filter((rule) => rule.startsWith("weaponclass;"))
		.map((rule) => rule.replace("weaponclass;tf_weapon_", ""))
		.filter((weapon) => !held.includes(weapon));
	return wrong.length > 0 ? `${cls} never holds ${wrong.join(", ")}` : null;
};

test("every goal uses a counter a plugin sends", () => {
	const dead = ALL.flatMap((job) =>
		job.tasks
			.filter((t) => !sent.has(t.module))
			.map((t) => `${job.name}: ${t.module}`)
	);
	expect(dead).toEqual([]);
	expect(Object.keys(THEME_GOALS).filter((code) => !sent.has(code))).toEqual(
		[]
	);
});

test("every goal can be finished: its maps, class and weapons fit its counter", () => {
	const broken = ALL.flatMap((job) =>
		job.tasks.flatMap((t) => {
			const why = impossible(t);
			return why ? [`${job.name}: ${t.description}: ${why}`] : [];
		})
	);
	expect(broken).toEqual([]);
});

test("no guild contract has a goal the job pool has", () => {
	const pool = new Set(POOL_JOBS.flatMap((job) => job.tasks.map(goalOf)));
	const copied = GUILD_JOBS.flatMap((job) =>
		job.tasks
			.filter((t) => pool.has(goalOf(t)))
			.map((t) => `${job.name}: ${t.description}`)
	);
	expect(copied).toEqual([]);
});

test("at least 100 jobs, each with its own name and its own goals", () => {
	expect(POOL_JOBS.length).toBeGreaterThanOrEqual(100);
	expect(GUILD_JOBS.length).toBeGreaterThanOrEqual(15);
	expect(new Set(ALL.map((job) => job.name)).size).toBe(ALL.length);
	expect(new Set(ALL.map(goalsOf)).size).toBe(ALL.length);
	for (const job of ALL) {
		expect(job.tasks.length, job.name).toBeGreaterThan(0);
		expect(job.tasks.length, job.name).toBeLessThanOrEqual(10);
		for (const t of job.tasks) {
			expect(t.description.length, job.name).toBeLessThanOrEqual(200);
			expect(t.description, job.name).not.toContain("#");
		}
	}
});

test("the pool has jobs for every class, the modes Titan runs and support play", () => {
	const jobsWith = (word: string) =>
		POOL_JOBS.filter((job) =>
			job.tasks.some((t) =>
				`${t.parameters ?? ""} ${t.map ?? ""}`.includes(word)
			)
		).length;
	for (const cls of CLASSES) {
		expect(jobsWith(`${cls}!SELF`), cls).toBeGreaterThanOrEqual(5);
	}
	for (const map of ["orange", "mvm_*", "mvm_ma_ep"]) {
		expect(jobsWith(map), map).toBeGreaterThanOrEqual(5);
	}
	const support = POOL_JOBS.filter((job) =>
		job.tasks.some((t) => ["assist", "extinguish", "heal"].includes(t.module))
	);
	expect(support.length).toBeGreaterThanOrEqual(5);
});

test("every Machine Attacks job of #1482 counts on episode maps only", () => {
	const elsewhere = NEW_MACHINE_ATTACKS_JOBS.filter((job) =>
		job.tasks.some((t) => !t.map?.startsWith("mvm_ma_ep"))
	);
	expect(elsewhere).toEqual([]);
});

test("guild contracts are the only ones with guild stars", () => {
	expect(GUILD_JOBS.every((job) => job.level === 4)).toBe(true);
	expect(POOL_JOBS.some((job) => job.level === 4)).toBe(false);
});
