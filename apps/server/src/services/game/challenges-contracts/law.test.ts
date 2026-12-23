import { describe, expect, it } from "bun:test";
import { isUnreadableFilter } from "@hype/game-contract";

import { filterOf } from "./law";

// titantf/titan#776: a rule that can't be read must count nothing, not everything.
describe("filterOf", () => {
	it("keeps a valid stored filter", () => {
		const filter = { gamemodes: { any: ["zombie mod"] }, v: 1 as const };
		expect(filterOf({ filter })).toEqual(filter);
	});

	it("counts nothing for a stored filter it can't read", () => {
		expect(isUnreadableFilter(filterOf({ filter: { v: 2 } }))).toBe(true);
	});

	it("counts nothing for a stored filter with a key it doesn't know", () => {
		const filter = { gamemodes: { any: ["zombie mod"] }, mode: "x", v: 1 };
		expect(isUnreadableFilter(filterOf({ filter }))).toBe(true);
	});

	it("reads the mode of legacy columns", () => {
		const filter = filterOf({
			gamemode: "Zombie Mod",
			map: "",
			parameters: "blue!SELF,red!ENEMY",
		});
		expect(filter.gamemodes?.any).toEqual(["zombie mod"]);
		expect(isUnreadableFilter(filter)).toBe(false);
	});

	it("counts nothing for legacy columns with an unknown token", () => {
		const filter = filterOf({ parameters: "notatoken;7!SELF", map: "" });
		expect(isUnreadableFilter(filter)).toBe(true);
	});

	it("means a renamed mission by its name now, stored or legacy", () => {
		const rule = (pattern: string) => ({
			caseSensitive: false,
			match: "exact" as const,
			pattern,
			wave: 3,
		});
		const filter = (pattern: string) => ({
			maps: { any: [rule(pattern)] },
			v: 1 as const,
		});
		expect(filterOf({ filter: filter("mvm_skullcove_Ultimate") })).toEqual(
			filter("mvm_skullcove_int_ultimate")
		);
		expect(filterOf({ filter: filter("mvm_skullcove") })).toEqual(
			filter("mvm_skullcove")
		);
	});

	it("an empty rule still counts everywhere (Play, Win Rounds)", () => {
		expect(filterOf({ parameters: "" })).toEqual({ v: 1 });
	});
});
