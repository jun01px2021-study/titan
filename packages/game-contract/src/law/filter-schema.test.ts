import { describe, expect, it } from "bun:test";

import { LawFilterSchema } from "./filter-schema";
import { readLegacyLaw } from "./legacy-parser";

// titantf/titan#776: a key the schema doesn't know (a typo, or a newer format)
// must make a filter unreadable, never be dropped so the rest counts wider.
describe("LawFilterSchema is strict", () => {
	it("reads a filter with only known keys", () => {
		const filter = {
			gamemodes: { any: ["zombie mod"] },
			self: { classes: ["soldier"], conditions: { all: [16] } },
			target: { kind: "robot", sameTeam: false, self: false },
			v: 1,
		};
		expect(LawFilterSchema.safeParse(filter).success).toBe(true);
	});

	it.each([
		["at the top", { mode: "zombie mod", v: 1 }],
		["in self", { self: { classs: ["soldier"] }, v: 1 }],
		["in a weapon list", { self: { weaponClasses: { all: ["x"] } }, v: 1 }],
		["in conditions", { self: { conditions: { any: [16] } }, v: 1 }],
		["in target", { target: { robot: true }, v: 1 }],
		[
			"in a name rule",
			{
				target: {
					name: {
						match: "exact",
						value: "Sir Nukesalot",
						regex: true,
						caseSensitive: false,
					},
				},
				v: 1,
			},
		],
		["in counts", { counts: { players: { op: "gte", value: 2 } }, v: 1 }],
		[
			"in a compare",
			{ counts: { total: { op: "gte", value: 2, max: 3 } }, v: 1 },
		],
		[
			"in a map rule",
			{
				maps: {
					any: [{ match: "exact", pattern: "mvm_rottenburg", waves: 2 }],
				},
				v: 1,
			},
		],
		["in placement", { placement: { alive: 1, scope: "my", top: 3 }, v: 1 }],
		["in streak", { streak: { kind: "onelife", max: 1, min: 0 }, v: 1 }],
		["in a timer", { timer: { count: 1, seconds: 5, ms: 1 }, v: 1 }],
	])("rejects an unknown key %s", (_where, filter) => {
		expect(LawFilterSchema.safeParse(filter).success).toBe(false);
	});

	it("reads a mission time limit in whole seconds from 1 (#357)", () => {
		const limit = (maxDuration: unknown) =>
			LawFilterSchema.safeParse({ maxDuration, v: 1 }).success;
		expect(limit(1200)).toBe(true);
		for (const bad of [0, -1, 1.5, "1200", null]) {
			expect(limit(bad)).toBe(false);
		}
	});

	it("reads critical hits only as true or not at all (#360)", () => {
		const reads = (crit: unknown) =>
			LawFilterSchema.safeParse({ crit, v: 1 }).success;
		expect(reads(true)).toBe(true);
		for (const bad of [false, 1, "true", null]) {
			expect(reads(bad)).toBe(false);
		}
		expect(readLegacyLaw("alive,crit").filter).toEqual({
			crit: true,
			self: { state: "alive" },
			v: 1,
		});
		expect(readLegacyLaw("crit!NOT").ok).toBe(false);
	});

	it("reads giant robot Soldiers by model and size (#358)", () => {
		const read = readLegacyLaw(
			"soldier!ENEMY,robot!ENEMY,model;*bot_soldier_boss,scale;1.5;m!ENEMY"
		);
		expect(read.ok).toBe(true);
		expect(read.filter.target).toEqual({
			classes: ["soldier"],
			kind: "robot",
			model: {
				caseSensitive: false,
				match: "contains",
				value: "bot_soldier_boss",
			},
			modelScale: { op: "gte", value: 1.5 },
			sameTeam: false,
			self: false,
		});
		for (const bad of [
			"model;",
			"model;*bot_soldier_boss!NOT",
			`model;${"m".repeat(64)}`,
			"scale;big;m",
			"scale;1.5",
			"scale;1.5;m!NOT",
		]) {
			expect(readLegacyLaw(bad).ok).toBe(false);
		}
	});

	it("still reads what the legacy parser writes", () => {
		const read = readLegacyLaw(
			"alive,robot!ENEMY,soldier!SELF,cond;16!SELF,weaponclass;tf_weapon_rocketlauncher,cond;5!ENEMY!NOT",
			"",
			"Zombie Mod"
		);
		expect(read.ok).toBe(true);
		expect(LawFilterSchema.safeParse(read.filter).success).toBe(true);
	});
});
