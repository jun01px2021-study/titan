// The effects of Unusual titles (#1449): every kind is on the list, each id
// once, which item types can be Unusual, and which effects each of them takes.
import { describe, expect, test } from "bun:test";

import {
	UNUSUAL_EFFECTS,
	UNUSUAL_ROLL_EFFECTS,
	unusualByName,
	unusualGameSpec,
	unusualRollEffects,
	unusualView,
} from "./unusual-effect-list";

import {
	canBeUnusual,
	UNUSUAL_ITEM_TYPES,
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

	test("each type takes the effects made for its place (#1727)", () => {
		for (const { type } of UNUSUAL_ITEM_TYPES) {
			expect(unusualRollEffects(type).length).toBeGreaterThan(100);
		}
		for (const type of [
			"Player Title",
			"Building Title",
			"Pet Title",
			"Limited Gravestone Message",
		]) {
			expect(unusualRollEffects(type)).toBe(UNUSUAL_ROLL_EFFECTS);
		}
		const kinds = (type: string) => [
			...new Set(unusualRollEffects(type).map((effect) => effect.kind)),
		];
		expect(kinds("Emote")).toEqual(["hat"]);
		expect(kinds("AFK Sprite")).toEqual(["hat"]);
		expect(kinds("Mini Hat")).toEqual(["hat"]);
		expect(kinds("Taunt")).toEqual(["taunt"]);
		// Summer Wave plays at the feet: right for a dancer, not for a title.
		expect(unusualRollEffects("Taunt").map(({ id }) => id)).toContain(3201);
		expect(unusualRollEffects("Hud Title")).toEqual([]);
		expect(unusualRollEffects(null)).toEqual([]);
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

describe("Unusual items", () => {
	test("the eight types only (#1727, #1949, #1998)", () => {
		expect(canBeUnusual("Player Title")).toBe(true);
		expect(canBeUnusual("Building Title")).toBe(true);
		expect(canBeUnusual("Pet Title")).toBe(true);
		expect(canBeUnusual("Gravestone Message")).toBe(true);
		expect(canBeUnusual("Limited Building Title")).toBe(true);
		expect(canBeUnusual("Emote")).toBe(true);
		expect(canBeUnusual("Limited AFK Sprite")).toBe(true);
		expect(canBeUnusual("Mini Hat")).toBe(true);
		expect(canBeUnusual("Taunt")).toBe(true);
		expect(unusualTypeWords()).toBe(
			"title, building title, pet title, gravestone, emote, AFK sprite, mini hat or custom taunt"
		);
		for (const type of [
			"Hud Title",
			"Taunt Reaction",
			"Emoticon",
			"Name Tag",
			// A hatched pet has a chance of its own (./pets/unusual).
			"Pet",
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
