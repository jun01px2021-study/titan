import { describe, expect, test } from "bun:test";

import {
	isItemStyle,
	itemStylesOf,
	levelSuffix,
	offeredStyles,
	styleChoice,
	styledName,
	styleLevelSource,
} from "./item-styles";
import { MEDAL_ITEMS, medalItemFunction } from "./medal-items";
import { FIXED_TITLE_KEYS } from "./title-keys";

describe("item styles (#1678)", () => {
	test("a title has the level of the role it stands for", () => {
		const source = (titleKey: string) => styleLevelSource({ titleKey });
		expect(source("role.admin")).toBe("admin");
		expect(source("role.mod")).toBe("admin");
		expect(source("role.rank.paragon")).toBe("admin");
		expect(source("contributor")).toBe("contributor");
		expect(source("contributor.5")).toBe("contributor");
		expect(source("donor.3")).toBe("donor");
		expect(source("hero")).toBe("hero");
	});

	test("a title without a real level has none", () => {
		const without = FIXED_TITLE_KEYS.filter(
			(titleKey) => styleLevelSource({ titleKey }) === null
		);
		const seasonTitle = "season.2026-s1.top1";
		expect(without).toEqual([
			"plus",
			"event.fishing",
			"event.hellburg",
			"event.host",
			"event.hunt",
			"event.legend-slayer",
			"event.legend-of-titan",
			"event.robot-australium",
			"event.robot-collector",
			"event.robot-cursed",
			"event.robot-overclocked",
			"sponsor",
			"card-designer",
		]);
		expect(styleLevelSource({ titleKey: seasonTitle })).toBeNull();
		expect(styleLevelSource({})).toBeNull();
		// A colour in `function` is no medal.
		expect(styleLevelSource({ function: "FF7A7A" })).toBeNull();
	});

	test("every medal of a family with levels has that family's level", () => {
		const families = new Map<string, Set<string | null>>();
		for (const medal of MEDAL_ITEMS) {
			const source = styleLevelSource({
				function: medalItemFunction(medal.id),
			});
			families.set(
				medal.family,
				(families.get(medal.family) ?? new Set()).add(source)
			);
		}
		const levelled = [...families]
			.map(([family, sources]) => [family, [...sources]] as const)
			.filter(([, sources]) => sources.some((s) => s !== null));
		expect(levelled).toEqual([
			["career", ["career"]],
			["prestige", ["career"]],
			["season", ["season"]],
			["collector", ["items", "cards"]],
			["contributor", ["contributor"]],
			["donor", ["donor"]],
		]);
	});

	test("a copy offers only the styles that change something", () => {
		expect(
			offeredStyles({ effect: false, level: null, moving: false })
		).toEqual([]);
		expect(offeredStyles({ effect: false, level: 0, moving: false })).toEqual(
			[]
		);
		expect(offeredStyles({ effect: true, level: 5, moving: true })).toEqual([
			"level",
			"still",
			"quiet",
		]);
	});

	test("the level follows the name only when it is picked", () => {
		const styles = { level: 5, offered: ["level" as const] };
		expect(styledName("Architect", { ...styles, picked: ["level"] })).toBe(
			"Architect Lv 5"
		);
		expect(styledName("Architect", { ...styles, picked: [] })).toBe(
			"Architect"
		);
		expect(styledName("Architect", null)).toBe("Architect");
		expect(levelSuffix(0)).toBe("");
	});

	test("a stored list is cleaned and put in order", () => {
		expect(itemStylesOf(["quiet", "gone", "level", "level"])).toEqual([
			"level",
			"quiet",
		]);
		expect(itemStylesOf(null)).toEqual([]);
		expect(isItemStyle("level")).toBe(true);
		expect(isItemStyle("Level")).toBe(false);
	});

	test("the choices are named like TF2 names a style", () => {
		expect(styleChoice("level", false)).toBe("Level hidden");
		expect(styleChoice("level", true)).toBe("Show level");
	});
});
