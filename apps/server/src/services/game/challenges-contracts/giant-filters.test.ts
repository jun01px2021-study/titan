import { describe, expect, it } from "bun:test";

import { readLegacyLaw } from "@hype/game-contract";

import { PAUSED_GAMEMODE } from "./game-fit";
import { isPausedFilter, planGiantFilter } from "./giant-filters";

const GIANT_WORDS = "name;*Giant,name;*Super,name;*Major,name;*Colonel";
const giantRule = `red!SELF,robot!ENEMY,${GIANT_WORDS},name;*Titan`;

/** A stored rule from before #812: giants by the words in their name. */
const byName = {
	maps: {
		any: [
			{ caseSensitive: false, match: "exact" as const, pattern: "mvm_bigrock" },
		],
	},
	self: { teams: ["red" as const] },
	target: {
		kind: "robot",
		names: ["Giant", "Super", "Major", "Colonel", "Titan"].map((value) => ({
			caseSensitive: false,
			match: "contains",
			value,
		})),
		sameTeam: false,
		self: false,
	},
	v: 1,
};

const paused = { gamemodes: { any: [PAUSED_GAMEMODE] }, v: 1 };

// titantf/titan#812: the one-off that moves stored giant rules to
// `target.giant` and unpauses the giant tasks paused on 17 Dec (#776).
describe("giant filter migration", () => {
	it("rewrites a giant-name rule to target.giant and keeps the rest", () => {
		const plan = planGiantFilter(byName, null);
		expect(plan.action).toBe("rewrite");
		if (plan.action !== "rewrite") {
			return;
		}
		expect(plan.filter.maps).toEqual(byName.maps);
		expect(plan.filter.self).toEqual(byName.self);
		expect(plan.filter.target).toEqual({
			giant: true,
			kind: "robot",
			sameTeam: false,
			self: false,
		});
		// a second run finds nothing to do
		expect(planGiantFilter(plan.filter, null)).toEqual({
			action: "keep",
			why: "giant",
		});
	});

	it("unpauses a paused giant task with its whole legacy rule", () => {
		const source = readLegacyLaw(giantRule, "", "*attack on teufort").filter;
		const plan = planGiantFilter(paused, source);
		expect(plan.action).toBe("unpause");
		if (plan.action !== "unpause") {
			return;
		}
		expect(isPausedFilter(plan.filter)).toBe(false);
		expect(plan.filter.gamemodes).toEqual(source.gamemodes);
		expect(plan.filter.target?.giant).toBe(true);
		expect(plan.filter.target?.names).toBeUndefined();
		expect(planGiantFilter(plan.filter, source).action).toBe("keep");
	});

	it("leaves other paused tasks paused", () => {
		const buster = readLegacyLaw("robot!ENEMY,name;*Sentry Buster").filter;
		expect(planGiantFilter(paused, buster)).toEqual({
			action: "keep",
			why: "paused",
		});
		const boss = readLegacyLaw("robot!ENEMY,name;Giant Soldier Boss").filter;
		expect(planGiantFilter(paused, boss).action).toBe("keep");
		expect(planGiantFilter(paused, null).action).toBe("keep");
	});

	it("leaves rules without giant words, and unreadable ones, alone", () => {
		const boss = readLegacyLaw("robot!ENEMY,name;Giant Soldier Boss").filter;
		expect(planGiantFilter(boss, null)).toEqual({
			action: "keep",
			why: "other",
		});
		expect(planGiantFilter({ bogus: 1, v: 1 }, null)).toEqual({
			action: "keep",
			why: "unreadable",
		});
	});
});
