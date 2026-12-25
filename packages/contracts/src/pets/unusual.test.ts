// Unusual pets (#1949): one in a hundred, only effects that suit a pet, each as
// likely as the others, and never a small effect next to it.
import { describe, expect, test } from "bun:test";

import type { PetCopy } from "../pets";
import { unusualEffect } from "../unusual-effect-list";
import { canBeUnusual } from "../unusual-effects";
import { petCopyView } from "./copy-view";
import { petEffect, rollPetGenes } from "./genes";
import { petSpecies } from "./species";
import { LEFT_OUT_PET_EFFECTS, UNUSUAL_PET_CHANCE_PCT } from "./unusual";
import {
	rollUnusualPet,
	UNUSUAL_PET_EFFECTS,
	withoutSmallEffect,
} from "./unusual-list";

/** A random source that gives these numbers, one after the other. */
const rolls = (...values: number[]) => {
	const left = [...values];
	return () => left.shift() ?? 0;
};

describe("the effects of a pet", () => {
	test("are the hat effects of the shared list without those left out", () => {
		expect(UNUSUAL_PET_EFFECTS.length).toBeGreaterThan(200);
		for (const { id, kind, out } of UNUSUAL_PET_EFFECTS) {
			expect(kind).toBe("hat");
			expect(out).toBe(false);
			expect(LEFT_OUT_PET_EFFECTS.map((effect) => effect.id)).not.toContain(id);
		}
		expect(new Set(UNUSUAL_PET_EFFECTS.map(({ id }) => id)).size).toBe(
			UNUSUAL_PET_EFFECTS.length
		);
	});

	test("every effect left out is on the shared list by that name, with a reason", () => {
		for (const { id, name, why } of LEFT_OUT_PET_EFFECTS) {
			expect(unusualEffect(id)).toMatchObject({ kind: "hat", name });
			expect(why).not.toBe("");
		}
	});

	test("no chest gives a pet, so it is not one of a chest's Unusual types", () => {
		expect(canBeUnusual("Pet")).toBe(false);
	});
});

describe("the roll", () => {
	test("is one in a hundred", () => {
		expect(UNUSUAL_PET_CHANCE_PCT).toBe(1);
		expect(rollUnusualPet(rolls(0))).toBeDefined();
		expect(rollUnusualPet(rolls(0.0099, 0.5))).toBeDefined();
		expect(rollUnusualPet(rolls(0.01, 0))).toBeUndefined();
		expect(rollUnusualPet(rolls(0.999, 0))).toBeUndefined();
		const all = Array.from({ length: 10_000 }, (_, at) =>
			rollUnusualPet(rolls(at / 10_000, 0.3))
		);
		expect(all.filter((id) => id !== undefined)).toHaveLength(100);
	});

	test("gives every effect the same chance", () => {
		const { length } = UNUSUAL_PET_EFFECTS;
		const ids = Array.from({ length }, (_, at) =>
			rollUnusualPet(rolls(0, (at + 0.5) / length))
		);
		expect(ids).toEqual(UNUSUAL_PET_EFFECTS.map(({ id }) => id));
		expect(rollUnusualPet(rolls(0, 0.999_999_999))).toBe(
			UNUSUAL_PET_EFFECTS.at(-1)?.id
		);
	});
});

describe("one effect at a time", () => {
	const species = petSpecies(1);
	if (!species) {
		throw new Error("no species 1");
	}
	// All zero but the effect: a Common pet with the first small effect.
	const genes = {
		...rollPetGenes(() => 0, species),
		effect: { hidden: [3, 4] as [number, number], shown: 1 },
	};
	const pet: PetCopy = {
		born: new Date(),
		food: 100,
		generation: 1,
		genes,
		name: "",
		parents: [],
		species: 1,
		xp: 0,
	};

	test("the small one goes, what it can pass on stays", () => {
		expect(petEffect(genes)).not.toBe("");
		const after = withoutSmallEffect(genes);
		expect(petEffect(after)).toBe("");
		expect(after.effect.hidden).toEqual([3, 4]);
		expect({ ...after, effect: null }).toEqual({ ...genes, effect: null });
		expect(withoutSmallEffect({})).toEqual({});
	});

	test("a card never shows both", () => {
		expect(petCopyView(pet)?.effect).not.toBe("");
		expect(petCopyView(pet, true)?.effect).toBe("");
	});
});
