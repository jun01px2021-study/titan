// The effects of Unusual titles (#1449): every kind is on the list, each id
// once, and only titles, building titles and Gravestone Messages can be Unusual.
import { describe, expect, test } from "bun:test";

import {
	UNUSUAL_EFFECTS,
	UNUSUAL_ROLL_EFFECTS,
	unusualByName,
	unusualGameSpec,
	unusualView,
} from "./unusual-effect-list";

import {
	canBeUnusual,
	unusualLine,
	unusualName,
	unusualTypeWords,
} from "./unusual-effects";

const GAME_SPEC = /^(hat|taunt|weapon) \w{1,63}$/;

describe("Unusual effect list", () => {
	test("holds hat, taunt and weapon effects, each id once and named", () => {
		const ids = UNUSUAL_EFFECTS.map((effect) => effect.id);
		expect(new Set(ids).size).toBe(ids.length);
		const count = (kind: string) =>
			UNUSUAL_EFFECTS.filter((effect) => effect.kind === kind).length;
		expect(count("hat")).toBeGreaterThanOrEqual(366);
		expect(count("taunt")).toBeGreaterThanOrEqual(209);
		expect(count("weapon")).toBe(4);
		for (const effect of UNUSUAL_EFFECTS) {
			expect(effect.id).toBeGreaterThan(0);
			expect(effect.name).not.toBe("");
			expect(effect.system).not.toBe("");
		}
	});

	test("names an effect by its id, null for anything else", () => {
		expect(unusualView(13)).toEqual({ id: 13, name: "Burning Flames" });
		expect(unusualView(701)).toEqual({ id: 701, name: "Hot" });
		for (const id of [undefined, null, 0, -1, 999_999, "13"]) {
			expect(unusualView(id)).toBeNull();
		}
	});
});

describe("the chest roll (#1725)", () => {
	test("leaves out the effects too wide for a title or at the feet", () => {
		const out = UNUSUAL_EFFECTS.filter((effect) => effect.out);
		expect(out.map((effect) => effect.name).sort()).toEqual([
			"Electric Impulse",
			"Heavy Rain",
			"Lavender Sensation",
			"Marigold Ritual",
			"Pumpkin Patch",
			"Snowy Spirit",
			"Summer Wave",
			"Verdant Phenomenon",
			"Void Crawlers",
			"Wildflower Meadows",
		]);
		expect(UNUSUAL_ROLL_EFFECTS.length).toBe(
			UNUSUAL_EFFECTS.length - out.length
		);
	});

	test("gives flat, tall and hat effects", () => {
		const ids = UNUSUAL_ROLL_EFFECTS.map((effect) => effect.id);
		// Luminous Shift, Dark Twilight, Burning Flames.
		expect(ids).toEqual(expect.arrayContaining([3227, 3134, 13]));
	});

	test("a copy with one it leaves out keeps its name and effect", () => {
		expect(unusualView(3201)).toEqual({ id: 3201, name: "Summer Wave" });
		expect(unusualGameSpec(3201)).toBe("taunt utaunt_waterwave_parent");
	});
});

describe("unusualGameSpec", () => {
	test("the words of the plugin's table (titan-hud/unusual_data.sp)", () => {
		expect(unusualGameSpec(3227)).toBe(
			"taunt utaunt_luminousdrift_purple_parent"
		);
		expect(unusualGameSpec(3134)).toBe(
			"taunt utaunt_constellations_purple_parent"
		);
	});

	test("kind and system, short enough for the plugin", () => {
		expect(unusualGameSpec(13)).toBe("hat superrare_burning1");
		expect(unusualGameSpec(701)).toBe("weapon weapon_unusual_hot_scattergun");
		expect(unusualGameSpec(null)).toBeNull();
		for (const { id } of UNUSUAL_EFFECTS) {
			// unusual-pure.sp: the system in 64 bytes, letters, digits and "_".
			expect(unusualGameSpec(id)).toMatch(GAME_SPEC);
		}
	});
});

describe("unusualByName", () => {
	test("each name is of one effect, so a name finds it", () => {
		const names = new Set(UNUSUAL_EFFECTS.map(({ name }) => name));
		expect(names.size).toBe(UNUSUAL_EFFECTS.length);
		expect(unusualByName("Burning Flames")).toEqual({
			id: 13,
			name: "Burning Flames",
		});
		expect(unusualByName("")).toBeNull();
		expect(unusualByName("Gone")).toBeNull();
	});
});

describe("Unusual titles", () => {
	test("titles, building titles and gravestones only (#1722)", () => {
		expect(canBeUnusual("Player Title")).toBe(true);
		expect(canBeUnusual("Building Title")).toBe(true);
		expect(canBeUnusual("Gravestone Message")).toBe(true);
		expect(canBeUnusual("Limited Building Title")).toBe(true);
		expect(unusualTypeWords()).toBe("title, building title or gravestone");
		for (const type of [
			"Hud Title",
			"Name Tag",
			"Death Card",
			"",
			null,
			undefined,
		]) {
			expect(canBeUnusual(type)).toBe(false);
		}
	});

	test("the words", () => {
		const effect = { id: 13, name: "Burning Flames" };
		expect(unusualLine(effect)).toBe("Unusual Effect: Burning Flames");
		expect(unusualName(effect, "Rare Title: Boss")).toBe(
			"Unusual Rare Title: Boss"
		);
		expect(unusualName(null, "Rare Title: Boss")).toBe("Rare Title: Boss");
	});
});
