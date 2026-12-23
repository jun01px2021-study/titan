// Every contract fits its game mode and its own text (titantf/titan#1747): the
// game can count it there, and it counts what it says. A waiting player was
// paid for "Place Top 3 in Slender Fortress"; who is in the round is
// law-round.test.ts, what the contracts themselves say is here.
import { describe, expect, test } from "bun:test";

import {
	GAME_MODE_OBJECTIVES,
	GAME_MODES,
} from "../../packages/contracts/src/game-modes";
import { MVM_STEPS, POOL_TASKS } from "./contract-pools";
import { type CheckedLaw, contractFaults } from "./law-check";
import { alone, sent } from "./sent-law-codes";

const check = (text: string, module: string, filter: CheckedLaw = {}) =>
	contractFaults({ filter, module, text });
const SLENDER = { gamemodes: { any: ["slender fortress"] } };
const MA = { gamemodes: { any: ["*machine attacks"] } };
const onMap = (pattern: string, wave?: number) => ({
	maps: { any: [{ pattern, ...(wave && { wave }) }] },
});

describe("every contract in the code", () => {
	test("counts what it says, in a mode where that happens", () => {
		expect(POOL_TASKS.length).toBeGreaterThan(300);
		const wrong = POOL_TASKS.flatMap((task) =>
			contractFaults(task).map((fault) => `${task.from}: ${fault}`)
		);
		expect(wrong).toEqual([]);
	});

	test("a mission step is on a map of Machine Attacks or MvM", () => {
		expect(MVM_STEPS.length).toBeGreaterThan(100);
		const wrong = MVM_STEPS.filter(
			({ maps }) =>
				maps.length === 0 || maps.some((map) => !map.startsWith("mvm_"))
		);
		expect(wrong).toEqual([]);
	});
});

describe("the check finds a contract that does not match its mode", () => {
	const TOP3 = { ...SLENDER, placement: { alive: 3 } };
	const BLU = { self: { teams: ["blue"] } };
	const WRONG: [string, string[]][] = [
		[
			"Top 3 without a place",
			check("Place Top 3 in Slender Fortress", "outlive", SLENDER),
		],
		[
			"Top 3 of another number",
			check("Place Top 6 in Slender Fortress", "outlive", TOP3),
		],
		[
			"the waiting team",
			check("Place Top 3 in Slender Fortress", "outlive", { ...TOP3, ...BLU }),
		],
		[
			"a mode the rule leaves out",
			check("Place Top 3 in Slender Fortress", "outlive", {
				placement: { alive: 3 },
			}),
		],
		[
			"an event the mode does not have",
			check("Win a wave in Slender Fortress", "win_wave", SLENDER),
		],
		[
			"a mode no server runs",
			check("Win Rounds", "win_round", {
				gamemodes: { any: ["christmas wonderland"] },
			}),
		],
		["a code nothing sends", check("Find Items", "pickup_item")],
		["the wrong class", check("Defeat the Boss as Soldier", "win_round")],
		[
			"the wrong map",
			check("Find 3 items on cp_orange_transport", "collect_item", {
				...onMap("cp_orange_plaza"),
			}),
		],
		[
			"any wave for one wave",
			check("Finish Wave 7", "win_wave", onMap("mvm_decoy")),
		],
		[
			"players where the text says robots",
			check("Destroy Robots", "kill", { target: { kind: "human" } }),
		],
		[
			"players where every enemy is a robot",
			check("Eliminate Jarated Enemies", "kill", {
				...onMap("mvm_"),
				target: { kind: "human" },
			}),
		],
		[
			"another player on an event that has none",
			check("Revive Players", "revive_player", {
				...MA,
				target: { kind: "human", sameTeam: true },
			}),
		],
		[
			"healing an enemy",
			check("Heal Teammates", "heal", { target: { sameTeam: false } }),
		],
	];
	for (const [what, faults] of WRONG) {
		test(what, () => expect(faults.length).toBeGreaterThan(0));
	}
});

describe("the check leaves a right contract alone", () => {
	const RIGHT: [string, string[]][] = [
		[
			"Top 3 in Slender Fortress",
			check("Place Top 3 in Slender Fortress", "outlive", {
				...SLENDER,
				placement: { alive: 3 },
				target: { sameTeam: true },
			}),
		],
		[
			"the other side, when the text says so",
			check("Win as Death on Deathrun", "win_round", {
				gamemodes: { any: ["deathrun"] },
				self: { teams: ["blue"] },
			}),
		],
		[
			"a kill anywhere",
			check("Get 15 kills as Scout", "kill", {
				self: { classes: ["scout"] },
			}),
		],
		["one wave", check("Finish Wave 7", "win_wave", onMap("mvm_decoy", 7))],
		[
			"a contract on hold",
			check("Win Rounds in Zombie Mod", "win_round", {
				gamemodes: { any: ["paused"] },
			}),
		],
		[
			"points captured in Machine Attacks",
			check("Capture Control Points", "capture_point", MA),
		],
	];
	for (const [what, faults] of RIGHT) {
		test(what, () => expect(faults).toEqual([]));
	}
});

test("the codes without another player are read from titan-law", () => {
	for (const code of ["revive_player", "kill_bomb_carrier", "win_wave"]) {
		expect(alone.has(code)).toBe(true);
	}
	for (const code of ["kill", "heal", "outlive", "destroy_building"]) {
		expect(alone.has(code)).toBe(false);
	}
	expect([...alone].filter((code) => !sent.has(code))).toEqual([]);
});

test("every game mode has something a contract can count", () => {
	const own = new Set(
		Object.values(GAME_MODE_OBJECTIVES).map((objective) => objective.mode)
	);
	expect(
		GAME_MODES.filter((mode) => mode.law.size === 0 && !own.has(mode.id))
	).toEqual([]);
});
