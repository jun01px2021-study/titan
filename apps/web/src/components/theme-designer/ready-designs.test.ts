/// <reference types="bun" />
import { expect, test } from "bun:test";
import { isKnownPiece } from "@hype/contracts/flair-catalog";
import { cleanLook } from "@hype/contracts/theme-look";
import { themeLookInputSchema } from "@hype/contracts/theme-look-schemas";

import { DESIGN_NAME_MAX, SITE_COLORS } from "./design-model";
import { READY_DESIGNS } from "./ready-designs";

test("the server takes every ready design, and draws all of it", () => {
	for (const { look } of READY_DESIGNS) {
		expect(themeLookInputSchema.parse(look)).toEqual(look as never);
		expect(cleanLook(look, isKnownPiece)).toEqual(look);
	}
});

test("every part a ready design names exists", () => {
	for (const { look, name } of READY_DESIGNS) {
		expect({ moves: look.effects?.length !== 0, name }).toEqual({
			name,
			moves: true,
		});
		expect(look.day).not.toEqual(SITE_COLORS.day);
		expect(name.length).toBeLessThanOrEqual(DESIGN_NAME_MAX);
	}
	const names = READY_DESIGNS.map(({ name }) => name);
	expect(new Set(names).size).toBe(names.length);
});
