// What the plugin says about a legend hit or kill (#1118): the class, weapon
// and team of a counter key's last parts or of `legend.killed`, read part by
// part (a bad part is not known, the hit still counts); a code's damage
// shared out over the details; detail keys share the cap of their base key.
//
// Run: bun test src/services/game/presentation-gamemodes/legends-source.test.ts
import { describe, expect, test } from "bun:test";

import { capKeyFor } from "../core/counters";
import {
	legendDetailKey,
	legendDetailOfKill,
	legendDetailOfParts,
	splitByWeight,
} from "./legends-source";

const NONE = { className: null, team: null, weapon: null };

describe("legendDetailOfParts", () => {
	test("no parts (the old keys) say nothing", () => {
		expect(legendDetailOfParts([])).toEqual(NONE);
	});

	test("class, defindex and team", () => {
		expect(legendDetailOfParts(["soldier", "18", "red"])).toEqual({
			className: "soldier",
			team: "red",
			weapon: "18",
		});
		expect(legendDetailOfParts(["SPY", "0042", "BLU"])).toEqual({
			className: "spy",
			team: "blu",
			weapon: "42",
		});
	});

	test("a part that does not read is null, the others stay", () => {
		expect(legendDetailOfParts(["wizard", "-1", "green"])).toEqual(NONE);
		expect(legendDetailOfParts(["heavy", "1234567", "red"])).toEqual({
			className: "heavy",
			team: "red",
			weapon: null,
		});
		expect(legendDetailOfParts(["medic", "x", "blu"])).toEqual({
			className: "medic",
			team: "blu",
			weapon: null,
		});
		expect(legendDetailOfParts(["pyro"])).toEqual({
			className: "pyro",
			team: null,
			weapon: null,
		});
	});
});

describe("legendDetailOfKill", () => {
	test("the killer fields of legend.killed", () => {
		expect(
			legendDetailOfKill({
				killerClass: "heavy",
				killerTeam: "red",
				killerWeapon: 424,
			})
		).toEqual({ className: "heavy", team: "red", weapon: "424" });
	});

	test("missing or null fields say nothing", () => {
		expect(legendDetailOfKill({})).toEqual(NONE);
		expect(
			legendDetailOfKill({
				killerClass: null,
				killerTeam: null,
				killerWeapon: null,
			})
		).toEqual(NONE);
	});

	test("one detail key per class, weapon and team", () => {
		expect(legendDetailKey(legendDetailOfParts(["scout", "13", "blu"]))).toBe(
			"scout|13|blu"
		);
		expect(legendDetailKey({})).toBe("||");
	});
});

describe("splitByWeight", () => {
	test("in proportion, whole, adding up to the total", () => {
		expect(splitByWeight(80, [3, 1])).toEqual([60, 20]);
		expect(splitByWeight(10, [1, 1, 1])).toEqual([4, 3, 3]);
		expect(splitByWeight(7, [5])).toEqual([7]);
	});

	test("all to the first when no weight is positive", () => {
		expect(splitByWeight(5, [0, 0])).toEqual([5, 0]);
	});
});

describe("capKeyFor", () => {
	test("legend detail keys count on the key without the detail", () => {
		const id = "65f1c0ffee0000000000abcd";
		expect(
			capKeyFor(
				"legend",
				[id, "soldier", "18", "red"],
				`legend:${id}:soldier:18:red`
			)
		).toBe(`legend:${id}`);
		expect(
			capKeyFor(
				"legend",
				["do", "kill", "scout", "13", "blu"],
				"legend:do:kill:scout:13:blu"
			)
		).toBe("legend:do:kill");
	});

	test("a play code has one cap whichever legend its keys name (#1791)", () => {
		const id = "65f1c0ffee0000000000abcd";
		for (const parts of [
			["do", id, "kill"],
			["do", id, "kill", "scout", "13", "blu"],
			["do", "65f1c0ffee0000000000ffff", "kill"],
		]) {
			expect(capKeyFor("legend", parts, ["legend", ...parts].join(":"))).toBe(
				"legend:do:kill"
			);
		}
	});

	test("keys without detail and other prefixes keep their own cap", () => {
		const id = "65f1c0ffee0000000000abcd";
		expect(capKeyFor("legend", [id], `legend:${id}`)).toBe(`legend:${id}`);
		expect(capKeyFor("legend", ["do", "kill"], "legend:do:kill")).toBe(
			"legend:do:kill"
		);
		expect(capKeyFor("stat", ["kills"], "stat:kills")).toBe("stat:kills");
	});
});
