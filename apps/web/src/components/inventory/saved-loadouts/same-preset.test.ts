/// <reference types="bun" />
// Sharing a preset again gives the same link while nothing in it changed.
import { describe, expect, test } from "bun:test";

import type { LoadoutPayload } from "@/components/tf2/loadouts/loadout-payload";

import { samePreset } from "./same-preset";

const wears = (cls: LoadoutPayload["class"], defindex: number) =>
	({
		class: cls,
		held: "primary",
		items: [{ defindex, slot: "primary" }],
		schemaVersion: 1,
	}) satisfies LoadoutPayload;

describe("the same preset", () => {
	const now = [wears("scout", 45), wears("soldier", 205)];

	test("has the same items on every class, in any order", () => {
		expect(samePreset(now, [...now].reverse())).toBe(true);
	});

	test("differs by one item, one class more or one less", () => {
		expect(samePreset(now, [wears("scout", 220), wears("soldier", 205)])).toBe(
			false
		);
		expect(samePreset(now, now.slice(0, 1))).toBe(false);
		expect(samePreset(now.slice(0, 1), now)).toBe(false);
		expect(samePreset(now, [wears("scout", 45), wears("pyro", 205)])).toBe(
			false
		);
	});
});
