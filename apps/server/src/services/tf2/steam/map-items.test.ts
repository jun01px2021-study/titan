// What a Steam backpack's items become: the skin, the wear and the unusual
// effect Steam sends as attributes, on the fixture catalog.
import { describe, expect, test } from "bun:test";

import {
	DEFINDEX,
	EFFECT,
	fixtureCatalog,
	SKIN,
} from "../trading/testing/fixture-catalog";
import { mapPlayerItem } from "./map-items";
import { type ItemInput, steamItem } from "./testing/fake-steam";

const QUALITY = { decorated: 15, strange: 11, unusual: 5 } as const;
/** Attributes as TF2's item schema numbers them. */
const PAINT_KIT = 834;
const WEAR = 725;
const EFFECT_ID = 134;
const TAUNT_EFFECT = 2041;

const catalog = fixtureCatalog();

const read = (item: Omit<ItemInput, "id">) =>
	mapPlayerItem(steamItem({ id: 1, ...item }), catalog);

describe("mapPlayerItem", () => {
	test("a skinned weapon: its skin, its wear and its picture", () => {
		const item = read({
			attributes: { [PAINT_KIT]: SKIN.nightOwl, [WEAR]: 0.2 },
			defindex: DEFINDEX.scattergun,
			quality: QUALITY.decorated,
		});
		expect(item).toMatchObject({
			iconUrl: "https://example.com/night-owl-scattergun.png",
			name: "Night Owl Scattergun (Factory New)",
			spec: {
				defindex: DEFINDEX.scattergun,
				quality: "decorated",
				skin: SKIN.nightOwl,
				wear: 1,
			},
		});
	});

	test("every wear, from the fraction Steam sends for it", () => {
		const wears = [0.2, 0.4, 0.600_000_023, 0.8, 1].map(
			(wear) =>
				read({
					attributes: { [PAINT_KIT]: SKIN.nightOwl, [WEAR]: wear },
					defindex: DEFINDEX.scattergun,
				})?.spec.wear
		);
		expect(wears).toEqual([1, 2, 3, 4, 5]);
	});

	test("an older skin is its weapon and the skin", () => {
		const item = read({
			attributes: { [EFFECT_ID]: EFFECT.hot, [WEAR]: 1 },
			defindex: DEFINDEX.oldNightOwl,
			quality: QUALITY.strange,
		});
		expect(item).toMatchObject({
			name: "Strange Hot Night Owl Scattergun (Battle Scarred)",
			spec: {
				defindex: DEFINDEX.scattergun,
				effect: EFFECT.hot,
				skin: SKIN.nightOwl,
				wear: 5,
			},
		});
	});

	test("a war paint has the one skin of its tool", () => {
		const item = read({
			attributes: { [WEAR]: 0.4 },
			defindex: DEFINDEX.civicDutyWarPaint,
			quality: QUALITY.decorated,
		});
		expect(item).toMatchObject({
			name: "Civic Duty Mk.II War Paint (Minimal Wear)",
			spec: { skin: SKIN.civicDuty, wear: 2 },
		});
	});

	test("an unusual taunt has its own effect", () => {
		const item = read({
			attributes: { [TAUNT_EFFECT]: EFFECT.showstopper },
			defindex: DEFINDEX.kazotskyKick,
			quality: QUALITY.unusual,
		});
		expect(item).toMatchObject({
			classes: ["scout", "soldier"],
			name: "Showstopper Taunt: Kazotsky Kick",
			spec: { effect: EFFECT.showstopper, quality: "unusual" },
		});
	});

	test("a weapon without a skin has neither field", () => {
		const spec = read({ defindex: DEFINDEX.scattergun })?.spec;
		expect(spec).toBeDefined();
		expect(Object.keys(spec ?? {})).not.toContain("skin");
		expect(Object.keys(spec ?? {})).not.toContain("wear");
	});
});

describe("a copy with more than its spec says", () => {
	const gun = (attributes: Record<number, number> = {}, customName?: string) =>
		read({
			attributes,
			defindex: DEFINDEX.scattergun,
			...(customName ? { customName } : {}),
		});

	const more: Record<string, number> = {
		"a killstreak effect": 2013,
		"a paint no can gives": 142,
		"a sheen": 2014,
		"a spell": 1009,
		"a strange part": 380,
	};
	for (const [what, attribute] of Object.entries(more)) {
		test(`${what} marks it`, () => {
			expect(gun({ [attribute]: 7 })?.extras).toBe(true);
		});
	}

	test("a gift with an item in it is marked", () => {
		const gift = steamItem({ defindex: DEFINDEX.scattergun, id: 1 });
		const inside = { ...gift, contained_item: { defindex: 200, id: 2 } };
		expect(mapPlayerItem(inside, catalog)?.extras).toBe(true);
	});

	test("a name tag marks it too, and a plain copy has no mark", () => {
		expect(gun({}, "My gun")?.extras).toBe(true);
		expect(gun()?.extras).toBeUndefined();
		expect(gun({ 229: 4000 })?.extras).toBeUndefined();
	});
});
