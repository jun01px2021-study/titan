/// <reference types="bun" />
import { expect, test } from "bun:test";

import { isMedal, poolNumbers } from "./pool";

const art = { i: "picture", m: "model" };

test("a slot offers its items once, oldest first, and only those with a picture and a model", () => {
	const items = {
		"13": { ...art, n: "Scattergun", s: "primary" },
		"200": { ...art, n: "Scattergun", s: "primary" },
		"45": { ...art, n: "The Force-a-Nature", s: "primary" },
		"46": { m: "model", n: "No picture", s: "primary" },
		"47": { n: "New one", nm: 1, s: "primary" },
		"5": { ...art, n: "Bat", s: "melee" },
	};
	expect(poolNumbers(items, "primary")).toEqual([13, 45, 47]);
	expect(poolNumbers(items, "melee")).toEqual([5]);
	expect(poolNumbers(items, "cosmetic")).toEqual([]);
});

test("a watch needs a picture only, and a crafting token is none", () => {
	const items = {
		"30": { i: "picture", n: "Invis Watch", s: "pda2" },
		"5013": { i: "picture", n: "Slot Token - PDA2", s: "pda2" },
	};
	expect(poolNumbers(items, "pda2")).toEqual([30]);
});

test("a medal is known by its place on the body", () => {
	expect(isMedal({ r: ["medal"] })).toBe(true);
	expect(isMedal({ r: ["hat"] })).toBe(false);
	expect(isMedal({})).toBe(false);
});
