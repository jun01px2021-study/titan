import { describe, expect, test } from "bun:test";
import { WARDROBE, type WardrobeItemDto } from "@hype/contracts/wardrobe";

import { TF_CLASSES } from "@/lib/class-avatar";
import { wardrobeWorn } from "./wardrobe-acts";
import { wardrobeMerc, wardrobeModels, wardrobeTurn } from "./wardrobe-models";

const dto = (id: string): WardrobeItemDto => {
	const item = WARDROBE.find((i) => i.id === id);
	if (!item) {
		throw new Error(`no wardrobe item ${id}`);
	}
	return { ...item, clip: item.clip ?? null, hours: 1, priceCents: 600 };
};

describe("wardrobe 3D models", () => {
	test("every catalogue item has a live figure on all nine classes", () => {
		for (const item of WARDROBE) {
			for (const cls of TF_CLASSES) {
				const merc = wardrobeMerc(dto(item.id), cls, "red");
				const models = wardrobeModels(dto(item.id), cls, "red");
				expect(Boolean(merc) !== Boolean(models)).toBe(true);
			}
		}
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
			const act = wardrobeMerc(dto(item.id), "soldier", "red")?.act;
			const models = wardrobeModels(dto(item.id), "soldier", "red");
			return JSON.stringify(
				act ?? [models?.clip, models?.hold, models?.effect?.id]
			);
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

	test("the figure opens facing the viewer and a taunt does not turn", () => {
		for (const item of WARDROBE) {
			expect(wardrobeTurn(dto(item.id))).toBe(
				item.kind === "taunt" ? "none" : "sway"
			);
		}
	});
});
