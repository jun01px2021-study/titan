import { describe, expect, test } from "bun:test";
import type { WornClassLook, WornItem } from "@hype/contracts/worn-look";
import type { ClassCatalog } from "@hype/tf-stage";

import { headSpec, wornNames, wornSpec } from "./worn-spec";

const CATALOG: ClassCatalog = {
	class: "soldier",
	items: {
		"1": { b: { hat: 1 }, m: "hats/officer", n: "Officer Hat", s: "cosmetic" },
		"2": {
			m: "misc/coat",
			n: "Coat",
			s: "cosmetic",
			st: { "0": {}, "1": { m: "misc/coat_open" } },
		},
		"3": { m: "weapons/boots", n: "Boots", s: "secondary", w: 1 },
		"4": { m: "weapons/launcher", n: "Launcher", s: "primary" },
		"5": { n: "Pin", s: "cosmetic" },
	},
	stock: {},
	v: 1,
};

const item = (def: number, more: Partial<WornItem> = {}): WornItem => ({
	def,
	effect: null,
	model: null,
	paint: null,
	quality: null,
	style: null,
	...more,
});

const look = (...items: WornItem[]): WornClassLook => ({
	class: "soldier",
	items,
	seenAt: "2026-12-17T00:00:00.000Z",
	team: "blu",
});

const models = (...items: WornItem[]) =>
	(wornSpec(CATALOG, look(...items)).items ?? []).map((i) =>
		typeof i === "string" ? i : i.model
	);

describe("a worn look on the stage", () => {
	test("cosmetics and worn weapons go on; held weapons and unknown items do not", () => {
		expect(models(item(1), item(3), item(4), item(5), item(999))).toEqual([
			"hats/officer",
			"weapons/boots",
		]);
		expect(
			wornNames(CATALOG, look(item(1), item(3), item(4), item(999), item(1)))
		).toEqual(["Officer Hat", "Boots"]);
	});

	test("class, team, paint and unusual effect come along", () => {
		const spec = wornSpec(
			CATALOG,
			look(item(2), item(1, { effect: 13, paint: 0xff_00_00 }))
		);
		expect(spec).toMatchObject({ cls: "soldier", team: "blu", unusual: 13 });
		expect(spec.items?.[1]).toMatchObject({ paint: 0xff_00_00 });
		expect(wornSpec(CATALOG, look(item(1))).unusual).toBeUndefined();
		// A weapon's own effect needs the weapon, which he does not hold.
		expect(
			wornSpec(CATALOG, look(item(4, { effect: 701 }))).unusual
		).toBeUndefined();
	});

	test("in one of TF2's poses he holds the weapon it is made for", () => {
		const catalog = { ...CATALOG, stock: { primary: 4 } };
		const spec = wornSpec(catalog, look(item(1)), {
			stance: "stance-stand_primary",
		});
		expect(spec.act).toEqual({ clip: "stand_primary" });
		expect(spec.items?.at(-1)).toMatchObject({
			held: true,
			model: "weapons/launcher",
		});
	});

	test("worn Wardrobe items change what he does and what burns over him", () => {
		const worn = look(item(1, { effect: 13 }));
		const spec = wornSpec(CATALOG, worn, {
			taunt: "taunt-kazotsky",
			unusual: "unusual-circling-heart",
		});
		expect(spec).toMatchObject({
			act: { clip: "kazotsky_kick" },
			unusual: 19,
		});
		expect(spec.yaw).toBeUndefined();
		expect(wornSpec(CATALOG, worn, { stance: "stance-2" }).unusual).toBe(13);
		expect(
			wornSpec(CATALOG, { ...worn, class: "heavy" }, { stance: "stance-6" }).act
		).toEqual({ clip: "bear_hug", hold: 0.82 });
		expect(wornSpec(CATALOG, worn, {})).toEqual(wornSpec(CATALOG, worn));
	});

	test("a bounty head is the same merc, seen as a head", () => {
		const worn = look(item(1));
		expect(headSpec(CATALOG, worn)).toEqual({
			...wornSpec(CATALOG, worn),
			view: "head",
		});
	});

	test("the style is the one sent, else the one whose model is worn", () => {
		expect(models(item(2, { style: 1 }))).toEqual(["misc/coat_open"]);
		expect(models(item(2, { model: "misc/Coat_Open" }))).toEqual([
			"misc/coat_open",
		]);
		expect(models(item(2, { model: "misc/coat" }))).toEqual(["misc/coat"]);
		expect(models(item(2))).toEqual(["misc/coat"]);
	});
});
