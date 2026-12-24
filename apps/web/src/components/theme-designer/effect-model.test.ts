/// <reference types="bun" />
import { expect, test } from "bun:test";
import { freshEffect, THEME_EFFECTS } from "@hype/contracts/theme-effects";
import type { ThemeEffect } from "@hype/contracts/theme-scenery";

import { SITE_COLORS } from "./design-model";
import { toggleEffect, withEffects } from "./effect-model";

const [rain, storm, lightning] = THEME_EFFECTS;
const ids = (effects: readonly ThemeEffect[]) => effects.map(({ id }) => id);

test("a third effect takes the place of the oldest", () => {
	if (!(rain && storm && lightning)) {
		throw new Error("There are fewer than three effects.");
	}
	const two = toggleEffect([freshEffect(rain)], storm);
	expect(ids(two)).toEqual([rain.id, storm.id]);
	expect(ids(toggleEffect(two, lightning))).toEqual([storm.id, lightning.id]);
	expect(ids(toggleEffect(two, rain))).toEqual([storm.id]);
});

test("a look without effects has no list", () => {
	const look = {
		...SITE_COLORS,
		motion: "none",
		pieces: {},
		scene: { id: "2fort", kind: "ready" },
	} as const;
	const effects = rain ? [freshEffect(rain)] : [];
	const on = withEffects(look, effects);
	expect(on.effects).toEqual(effects);
	expect(withEffects(on, [])).toEqual(look);
});
