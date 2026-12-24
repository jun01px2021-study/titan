import { describe, expect, test } from "bun:test";
import { WARDROBE, wardrobeKindOf } from "@hype/contracts/wardrobe-catalog";
import {
	type ClassCatalog,
	UNUSUAL_EFFECT_IDS,
	unusualId,
} from "@hype/tf-stage";

import { TF_CLASSES } from "@/lib/class-avatar";
import { wardrobeWorn } from "./wardrobe-acts";
import {
	wardrobeArmed,
	wardrobeClasses,
	wardrobeMerc,
} from "./wardrobe-models";

const dto = (id: string) => ({
	id,
	kind: wardrobeKindOf(id) ?? ("unusual" as const),
});

/** A Soldier's stock and nothing else. */
const SOLDIER: ClassCatalog = {
	class: "soldier",
	items: {
		"6": { m: "weapons/shovel", n: "Shovel", s: "melee" },
		"10": { m: "weapons/shotgun", n: "Shotgun", s: "secondary" },
		"18": { m: "weapons/launcher", n: "Rocket Launcher", s: "primary" },
	},
	stock: { melee: 6, primary: 18, secondary: 10 },
	v: 1,
};

describe("wardrobe 3D models", () => {
	test("every catalogue item has a live figure on all nine classes", () => {
		for (const item of WARDROBE) {
			for (const cls of TF_CLASSES) {
				const merc = wardrobeMerc(item, cls, "red");
				expect(merc?.act === undefined).toBe(item.kind === "unusual");
				expect(merc?.unusual === undefined).toBe(item.kind !== "unusual");
			}
		}
	});

	test("every unusual is an effect the stage can draw", () => {
		const effects = WARDROBE.filter((item) => item.kind === "unusual").map(
			(item) => unusualId(wardrobeMerc(item, "soldier", "red")?.unusual)
		);
		expect(UNUSUAL_EFFECT_IDS).toEqual(expect.arrayContaining(effects));
		expect(wardrobeMerc(dto("unusual-pocket-sentry"), "spy", "blu")).toEqual({
			cls: "spy",
			pose: "proud",
			team: "blu",
			unusual: "pocket-sentry",
		});
	});

	test("a stance on TF2's own animation can be tried on all nine classes", () => {
		for (const cls of TF_CLASSES) {
			expect(wardrobeMerc(dto("stance-4"), cls, "blu")).toEqual({
				act: { clip: "kazotsky_kick", hold: 0.3 },
				cls,
				team: "blu",
			});
		}
	});

	test("Open Arms holds each class where his own arms are open", () => {
		const act = (cls: (typeof TF_CLASSES)[number]) =>
			wardrobeMerc(dto("stance-6"), cls, "red")?.act;
		expect(act("soldier")).toEqual({ clip: "bear_hug", hold: 0.11 });
		expect(act("heavy")).toEqual({ clip: "bear_hug", hold: 0.82 });
		expect(wardrobeWorn({ stance: "stance-6" }, "spy")).toEqual({
			act: { clip: "bear_hug", hold: 0.55 },
		});
	});

	test("no two items show the same moment of the same animation", () => {
		const shown = WARDROBE.map((item) => {
			const merc = wardrobeMerc(item, "soldier", "red");
			return JSON.stringify(merc?.act ?? merc?.unusual);
		});
		expect(new Set(shown).size).toBe(WARDROBE.length);
	});

	test("At Ease holds the idle loop while both hands hang loose", () => {
		const act = wardrobeMerc(dto("stance-1"), "soldier", "red")?.act;
		expect(act?.clip).toBe("loser");
		// Measured on the posing Soldier: the hands hang at the hips from 0 to
		// 0.18 of the idle loop; from 0.19 the right hand comes up to the head.
		expect(act?.hold).toBeGreaterThanOrEqual(0);
		expect(act?.hold).toBeLessThan(0.18);
	});

	test("a figure does one thing, with a worn effect over it", () => {
		expect(wardrobeWorn(undefined, "soldier")).toEqual({});
		expect(
			wardrobeWorn(
				{ stance: "stance-2", unusual: "unusual-burning-flames" },
				"soldier"
			)
		).toEqual({ act: { clip: "crouch_melee" }, unusual: 13 });
		// The laughing avatar plays.
		expect(wardrobeWorn({ avatar: "avatar-laugh" }, "medic")).toEqual({
			act: { clip: "schadenfreude" },
		});
	});

	test("TF2's own effects, taunts and poses need no row of their own", () => {
		expect(wardrobeMerc(dto("unusual-34"), "medic", "red")).toEqual({
			cls: "medic",
			pose: "proud",
			team: "red",
			unusual: 34,
		});
		expect(wardrobeWorn({ taunt: "taunt-1118" }, "scout")).toEqual({
			act: { clip: ["conga"], first: true, taunt: true },
		});
		expect(wardrobeWorn({ stance: "stance-taunt-1118" }, "scout")).toEqual({});
		expect(wardrobeWorn({ stance: "stance-winner" }, "spy")).toEqual({
			act: { clip: "winner" },
			armed: "winner",
		});
	});

	test("a pose of one class does nothing on another", () => {
		const worn = { stance: "stance-stand_item1-spy" };
		expect(wardrobeWorn(worn, "spy").act).toEqual({ clip: "stand_item1" });
		expect(wardrobeWorn(worn, "medic")).toEqual({});
	});

	test("he holds the weapon a TF2 pose is made for", () => {
		const item = dto("stance-stand_secondary");
		expect(wardrobeArmed(item, "soldier")).toBe(true);
		const merc = wardrobeMerc(item, "soldier", "red", SOLDIER);
		expect(merc?.items).toHaveLength(1);
		expect(merc?.items?.[0]).toMatchObject({
			held: true,
			model: "weapons/shotgun",
		});
		expect(wardrobeMerc(item, "soldier", "red")?.items).toBeUndefined();
		expect(wardrobeArmed(dto("stance-2"), "soldier")).toBe(false);
	});

	test("a weapon's effect burns only on a weapon in his hands", () => {
		const unusual = "unusual-701";
		expect(wardrobeWorn({ unusual }, "soldier")).toEqual({
			armed: "proud",
			unusual: 701,
		});
		expect(wardrobeWorn({ taunt: "taunt-1118", unusual }, "soldier")).toEqual({
			act: { clip: ["conga"], first: true, taunt: true },
		});
	});

	test("an item goes on the classes that can do it, on all without a list", () => {
		expect(wardrobeClasses(["spy", "medic"])).toEqual(
			TF_CLASSES.filter((cls) => cls === "medic" || cls === "spy")
		);
		expect(wardrobeClasses(undefined)).toEqual(TF_CLASSES);
	});
});
