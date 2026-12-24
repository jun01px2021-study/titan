// The fonts of "Surprise me" (#1887): every font can be the one of the
// headings, each with the text fonts that go with it. A wide font starts
// smaller, so a long name still fits on a phone.
import { SITE_FONT } from "@hype/contracts/theme-lettering";
import type { ThemeLook } from "@hype/contracts/theme-look";

import { fontOf, putFont, weightsOf } from "./font-model";
import { pick, pickNew, type Random, type Range, within } from "./random-pick";

/** The fonts that are easy to read in a long text, each at its best size. */
const TEXT_SIZES: Readonly<Record<string, Range>> = {
	"comic-neue": [102, 110],
	"exo-2": [98, 104],
	lora: [99, 106],
	merriweather: [90, 96],
	montserrat: [92, 98],
	nunito: [98, 106],
	oxanium: [96, 103],
	[SITE_FONT]: [96, 106],
};
const PLAIN = ["nunito", "montserrat", SITE_FONT];
const ROUND = ["nunito", "comic-neue", SITE_FONT];
const TECH = ["exo-2", "oxanium", "montserrat"];
const BOOK = ["lora", "merriweather", "nunito"];

interface Head {
	id: string;
	size: Range;
	/** Left out: none. */
	spacing?: Range;
	/** The text fonts that go with it. */
	texts: readonly string[];
}

/** Every font of @hype/contracts/theme-fonts, and the site's own. */
const HEADS: readonly Head[] = [
	{ id: SITE_FONT, size: [100, 114], spacing: [-3, 0], texts: TECH },
	{ id: "bowlby-one", size: [80, 90], texts: PLAIN },
	{ id: "alfa-slab-one", size: [84, 95], texts: PLAIN },
	{ id: "saira-stencil-one", size: [92, 106], spacing: [0, 3], texts: TECH },
	{ id: "black-ops-one", size: [84, 96], texts: TECH },
	{ id: "russo-one", size: [90, 104], texts: TECH },
	{ id: "passion-one", size: [108, 124], texts: PLAIN },
	{ id: "bangers", size: [106, 122], spacing: [1, 4], texts: ROUND },
	{ id: "luckiest-guy", size: [92, 104], spacing: [0, 2], texts: ROUND },
	{ id: "lilita-one", size: [100, 114], texts: ROUND },
	{ id: "comic-neue", size: [102, 114], texts: ROUND },
	{ id: "bubblegum-sans", size: [106, 120], texts: ROUND },
	{ id: "press-start-2p", size: [80, 80], spacing: [-5, -3], texts: TECH },
	{ id: "vt323", size: [120, 136], texts: TECH },
	{ id: "silkscreen", size: [80, 88], spacing: [-4, -1], texts: TECH },
	{ id: "pixelify-sans", size: [98, 112], texts: TECH },
	{ id: "playfair-display", size: [98, 112], texts: BOOK },
	{ id: "cinzel", size: [86, 98], spacing: [0, 3], texts: BOOK },
	{ id: "lora", size: [98, 110], texts: BOOK },
	{ id: "merriweather", size: [90, 100], texts: BOOK },
	{ id: "abril-fatface", size: [94, 108], texts: BOOK },
	{ id: "caveat", size: [118, 134], texts: ROUND },
	{ id: "pacifico", size: [92, 104], texts: ROUND },
	{ id: "permanent-marker", size: [88, 98], texts: ROUND },
	{ id: "kalam", size: [100, 112], texts: ROUND },
	{ id: "orbitron", size: [80, 92], spacing: [0, 2], texts: TECH },
	{ id: "audiowide", size: [82, 94], texts: TECH },
	{ id: "exo-2", size: [98, 110], texts: TECH },
	{ id: "oxanium", size: [96, 108], texts: TECH },
	{ id: "michroma", size: [80, 84], spacing: [-3, 0], texts: TECH },
	{ id: "creepster", size: [106, 122], spacing: [2, 5], texts: BOOK },
	{ id: "metal-mania", size: [104, 118], spacing: [1, 4], texts: BOOK },
	{ id: "unifrakturcook", size: [106, 122], texts: BOOK },
	{ id: "oswald", size: [100, 116], spacing: [0, 5], texts: PLAIN },
	{ id: "montserrat", size: [90, 102], spacing: [-3, 0], texts: PLAIN },
	{ id: "nunito", size: [98, 110], texts: PLAIN },
	{ id: "rajdhani", size: [108, 122], spacing: [0, 3], texts: TECH },
];
const NO_SPACING: Range = [0, 0];
const TEXT_SPACING: Range = [0, 2];
const HEAD_WEIGHTS: Range = [600, 900];
const TEXT_WEIGHTS: Range = [400, 500];
const ONLY_WEIGHT = 400;

/** One of the weights of a font in `range`, or of all it has. */
function weightIn(id: string, [min, max]: Range, random: Random): number {
	const all = weightsOf(id);
	const fit = all.filter((weight) => weight >= min && weight <= max);
	return pick(fit.length > 0 ? fit : all, random) ?? ONLY_WEIGHT;
}

/** The look with another pair of fonts than it had before. */
export function withRandomFonts(
	look: ThemeLook,
	before: ThemeLook | undefined,
	random: Random
): ThemeLook {
	const old = before ?? look;
	const oldHead = fontOf(old, "head").id;
	const oldText = fontOf(old, "text").id;
	const head = pickNew(HEADS, ({ id }) => id === oldHead, random);
	if (!head) {
		return look;
	}
	const texts = head.texts.filter((id) => id !== head.id);
	const text = pickNew(texts, (id) => id === oldText, random) ?? SITE_FONT;
	const dressed = putFont(look, "head", {
		id: head.id,
		size: within(head.size, random),
		spacing: within(head.spacing ?? NO_SPACING, random),
		weight: weightIn(head.id, HEAD_WEIGHTS, random),
	});
	return putFont(dressed, "text", {
		id: text,
		size: within(TEXT_SIZES[text] ?? [100, 100], random),
		spacing: within(TEXT_SPACING, random),
		weight: weightIn(text, TEXT_WEIGHTS, random),
	});
}
