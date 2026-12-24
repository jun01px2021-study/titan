import { describe, expect, test } from "bun:test";
import { THEME_FONTS } from "@hype/contracts/theme-fonts";
import type { ThemeLook } from "@hype/contracts/theme-look";

import { SITE_COLORS } from "./design-model";
import { fontOf, putFont, weightsOf, withFont } from "./font-model";

const LOOK: ThemeLook = {
	...SITE_COLORS,
	motion: "none",
	pieces: {},
	scene: { id: "2fort", kind: "ready" },
};

describe("fonts of a design", () => {
	test("the site's own fonts leave no trace in a look", () => {
		const head = withFont(fontOf(LOOK, "head"), "head", "bangers");
		const look = putFont(LOOK, "head", head);
		expect(look.fonts).toEqual({ head });
		expect(putFont(look, "head", withFont(head, "head", "site"))).toEqual(LOOK);
		expect(putFont(LOOK, "text", fontOf(LOOK, "text"))).toEqual(LOOK);
	});

	test("one part changes and the other stays", () => {
		const head = withFont(fontOf(LOOK, "head"), "head", "cinzel");
		const text = withFont(fontOf(LOOK, "text"), "text", "lora");
		const look = putFont(putFont(LOOK, "head", head), "text", text);
		expect(look.fonts).toEqual({ head, text });
		expect(putFont(look, "head", fontOf(LOOK, "head")).fonts).toEqual({ text });
	});

	test("a font starts in a weight it has, and keeps the size", () => {
		const big = { ...fontOf(LOOK, "head"), size: 130 };
		for (const { id } of THEME_FONTS) {
			const font = withFont(big, "head", id);
			expect(weightsOf(id)).toContain(font.weight);
			expect(font.size).toBe(130);
		}
		expect(withFont(big, "head", "montserrat").weight).toBe(700);
		expect(withFont(big, "text", "comic-neue").weight).toBe(400);
	});
});
