/// <reference types="bun" />

/** The Gravestone Message shop items (#255): valid texts, several rarities and prices. */
import { describe, expect, test } from "bun:test";
import { parseEffectFunction } from "@hype/contracts/item-effect-functions";
import { itemEffectOf } from "@hype/contracts/item-effects";

import { GRAVESTONE_ITEMS } from "./gravestone-items";

const textOf = (type: string, fn: string): string => {
	const spec = itemEffectOf(type);
	if (!spec) {
		throw new Error(type);
	}
	const parsed = parseEffectFunction(spec, fn);
	if (!parsed.ok) {
		throw new Error(`${fn}: ${parsed.problem}`);
	}
	return parsed.value.text;
};

describe("Gravestone Message items", () => {
	const texts = GRAVESTONE_ITEMS.map((i) => textOf(i.type, i.function));
	const written = texts.filter((t) => t !== "");

	test("at least 20 written messages and one blank one, all allowed texts", () => {
		expect(written.length).toBeGreaterThanOrEqual(20);
		expect(texts.length - written.length).toBe(1);
		expect(new Set(written).size).toBe(written.length);
	});

	test("across rarities and prices, with their own ids and names", () => {
		const count = (pick: (i: (typeof GRAVESTONE_ITEMS)[number]) => unknown) =>
			new Set(GRAVESTONE_ITEMS.map(pick)).size;
		expect(count((i) => i.quality)).toBeGreaterThanOrEqual(4);
		expect(count((i) => i.price)).toBeGreaterThanOrEqual(4);
		expect(count((i) => i.legacyId)).toBe(GRAVESTONE_ITEMS.length);
		expect(count((i) => i.name)).toBe(GRAVESTONE_ITEMS.length);
	});
});
