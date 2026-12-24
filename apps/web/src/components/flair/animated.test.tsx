import { describe, expect, test } from "bun:test";
import { FLAIR, type FlairItem } from "@hype/contracts/flair-catalog";
import { renderToStaticMarkup } from "react-dom/server";

import {
	BackdropArt,
	BannerArt,
	EffectArt,
	FrameArt,
} from "@/components/flair/art";
import { nameplateClass, nameStyleClass } from "@/components/flair/flair-model";
import { HatArt } from "@/components/flair/hat-art";
import { ThemeBannerMotion } from "@/components/flair/theme-scene";

/** The markup or class an item is drawn with, wherever it shows. */
function drawn(item: FlairItem): string {
	switch (item.kind) {
		case "hat":
			return renderToStaticMarkup(<HatArt id={item.id} />);
		case "frame":
			return renderToStaticMarkup(<FrameArt id={item.id} />);
		case "backdrop":
			return renderToStaticMarkup(<BackdropArt id={item.id} />);
		case "banner":
			return renderToStaticMarkup(<BannerArt id={item.id} />);
		case "effect":
			return renderToStaticMarkup(<EffectArt id={item.id} />);
		case "nameplate":
			return nameplateClass(item.id);
		case "nameStyle":
			return nameStyleClass(item.id);
		case "theme":
			return renderToStaticMarkup(<ThemeBannerMotion theme={item.id} />);
		default:
			return "";
	}
}

/**
 * What only a moving item of a kind has. Effects are particles that always
 * move, a theme has moving layers, the rest use .flair-anim.
 */
function motionHook(kind: FlairItem["kind"]): string {
	if (kind === "effect") {
		return "flair-effect";
	}
	return kind === "theme" ? "theme-layer--" : "flair-anim";
}

/**
 * A site theme is drawn by its style sheet, not by a component:
 * site-themes.contrast.test.ts in @hype/ui looks at its art and its motion.
 */
const DRAWN_IN_CSS = new Set<FlairItem["kind"]>(["siteTheme"]);

/**
 * Kinds the site does not draw yet: eng/legacy-medal shipped the medals on the server and in
 * the catalogue only, so a medal has no art to move. Once it is drawn, take it out of here.
 */
const NOT_DRAWN_YET = new Set<FlairItem["kind"]>(["badge"]);

const SVG_TAG = /<svg[^>]*>/g;
const HAS_SIZE_CLASS = /class="[^"]*size-/;

test("buttons and menus leave hats and frames at their own size (#1604)", () => {
	// They draw an svg without a `size-` class as a small icon.
	const small = FLAIR.filter((i) => i.kind === "hat" || i.kind === "frame")
		.filter((item) =>
			(drawn(item).match(SVG_TAG) ?? []).some(
				(tag) => !HAS_SIZE_CLASS.test(tag)
			)
		)
		.map((item) => item.id);
	expect(small).toEqual([]);
});

describe("animated flair", () => {
	test("kinds without art are not drawn yet", () => {
		for (const item of FLAIR.filter((i) => NOT_DRAWN_YET.has(i.kind))) {
			expect({ id: item.id, drawn: drawn(item) }).toEqual({
				id: item.id,
				drawn: "",
			});
		}
	});

	test("every kind has items that move", () => {
		const kinds = new Set(FLAIR.filter((i) => i.animated).map((i) => i.kind));
		for (const kind of new Set(FLAIR.map((i) => i.kind))) {
			expect(kinds.has(kind) || DRAWN_IN_CSS.has(kind)).toBe(true);
		}
	});

	test("every item marked animated is drawn with its motion hook", () => {
		for (const item of FLAIR.filter(
			(i) =>
				i.animated && !NOT_DRAWN_YET.has(i.kind) && !DRAWN_IN_CSS.has(i.kind)
		)) {
			const html = drawn(item);
			expect({
				id: item.id,
				moves: html.includes(motionHook(item.kind)),
			}).toEqual({
				id: item.id,
				moves: true,
			});
		}
	});

	test("items not marked animated stay still", () => {
		for (const item of FLAIR.filter(
			(i) => !i.animated && i.kind !== "effect"
		)) {
			expect({
				id: item.id,
				moves: drawn(item).includes(motionHook(item.kind)),
			}).toEqual({ id: item.id, moves: false });
		}
	});
});
