/// <reference types="bun" />
// The cards, moves and layout of the theme designer (#1835).
import { describe, expect, test } from "bun:test";
import type { ThemeLook } from "@hype/contracts/theme-look";
import {
	CARD_STYLES,
	cleanCards,
	cleanLayout,
	cleanMoves,
	THEME_LAYOUTS,
	THEME_MOVES,
} from "@hype/contracts/theme-parts";

import { SITE_COLORS } from "./design-model";
import {
	CARD_LOOKS,
	cardsIn,
	LAYOUT_NAMES,
	MOVE_NAMES,
	USUAL,
	withCards,
	withLayout,
	withMove,
} from "./parts-model";

const LOOK: ThemeLook = {
	...SITE_COLORS,
	motion: "none",
	pieces: {},
	scene: { id: "2fort", kind: "ready" },
};
const idsOf = (choices: readonly { id: string }[]) =>
	choices.map(({ id }) => id).sort();

describe("cards, moves and layout", () => {
	test("every style starts from amounts the server takes", () => {
		expect(CARD_LOOKS.map(({ start }) => start.style)).toEqual([
			...CARD_STYLES,
		]);
		for (const { start } of CARD_LOOKS) {
			expect(cleanCards(start)).toEqual(start);
		}
	});

	test("every choice has a name", () => {
		for (const part of ["banner", "place", "shape"] as const) {
			expect(idsOf(LAYOUT_NAMES[part].choices)).toEqual(
				[...THEME_LAYOUTS[part], USUAL].sort()
			);
		}
		for (const part of ["button", "card", "entrance"] as const) {
			expect(idsOf(MOVE_NAMES[part].choices)).toEqual(
				[...THEME_MOVES[part]].sort()
			);
		}
	});

	test("the same style again keeps what was set", () => {
		const glass = cardsIn("glass", undefined);
		const mine = glass && { ...glass, blur: 3 };
		expect(cardsIn("glass", mine)).toEqual(mine);
		expect(cardsIn("paper", mine)?.style).toBe("paper");
	});

	test("a part back to the usual leaves nothing behind", () => {
		const centered = withLayout(LOOK, "place", "center");
		expect(centered.layout).toEqual({ place: "center" });
		expect(withLayout(centered, "place", undefined)).toEqual(LOOK);
		const both = withMove(withMove(LOOK, "card", "tilt"), "entrance", "rise");
		expect(withMove(both, "card", undefined).moves).toEqual({
			entrance: "rise",
		});
		expect(withCards(withCards(LOOK, CARD_LOOKS[0]?.start), undefined)).toEqual(
			LOOK
		);
	});

	test("what is not known is dropped", () => {
		expect(cleanCards({ ...CARD_LOOKS[0]?.start, page: 5 })).toBeUndefined();
		expect(cleanLayout({ banner: "sky", shape: "shield" })).toEqual({
			shape: "shield",
		});
		expect(cleanMoves({ card: "explode" })).toBeUndefined();
	});
});
