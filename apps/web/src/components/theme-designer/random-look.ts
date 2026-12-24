// "Surprise me" in the theme designer (#1783, #1887): a random whole look, from
// everything a member may set but a picture of their own. Loaded with the first
// press. A new option belongs in here too: random-look.test.ts fails until it
// can come up.
import { flairOfKind } from "@hype/contracts/flair-catalog";
import { THEME_COVERS } from "@hype/contracts/flair-themes";
import {
	READY_SCENES,
	THEME_BLEND_MID_MAX,
	type ThemeLook,
	type ThemeScene,
} from "@hype/contracts/theme-look";
import { readableLook } from "@hype/contracts/theme-readable";
import { DRAWN_SCENES } from "@hype/contracts/theme-scenes";

import {
	blendOf,
	type ColorSet,
	hslHex,
	ownedThemes,
	SITE_COLORS,
} from "./design-model";
import { withRandomFonts } from "./random-fonts";
import {
	withRandomCards,
	withRandomEffects,
	withRandomExtras,
	withRandomFinish,
	withRandomLayout,
	withRandomMoves,
} from "./random-parts";
import { pick, pickNew, type Random, type Range, within } from "./random-pick";

/** What a surprise is made from. */
export interface SurpriseFrom {
	/** The look on the page now; the next one is clearly another. */
	before?: ThemeLook;
	/** The items the member owns: no other piece or theme is used. */
	owned: ReadonlySet<string>;
	random?: Random;
}

/** How often a surprise dresses one kind. */
const PIECE_CHANCE = 0.6;
/** How often the scene is one of the member's shop themes, or a blend. */
const THEME_CHANCE = 0.15;
const BLEND_CHANCE = 0.2;

const SCENES = [
	...DRAWN_SCENES.map(({ id }) => ({ id, kind: "drawn" as const })),
	...READY_SCENES.map(({ id }) => ({ id, kind: "ready" as const })),
];

/** A blend of two to five colors, light by day and dark by night. */
function randomBlend(random: Random): ThemeScene {
	const count = within([2, THEME_BLEND_MID_MAX + 2], random);
	const hue = within([0, 359], random);
	const turn = within([40, 150], random);
	const colors = (saturation: number, [first, last]: Range) =>
		Array.from({ length: count }, (_, i) => {
			const way = i / (count - 1);
			return hslHex(hue + turn * way, saturation, first + (last - first) * way);
		});
	return {
		angle: within([0, 71], random) * 5,
		day: blendOf(colors(68, [88, 73])),
		kind: "blend",
		night: blendOf(colors(52, [12, 28])),
	};
}

/** Another scene than the one before, and never a picture of their own. */
export function randomScene({
	before,
	owned,
	random = Math.random,
}: SurpriseFrom): ThemeScene {
	const old = before?.scene;
	const roll = random();
	if (roll < THEME_CHANCE) {
		const themes = ownedThemes(owned).filter(
			({ id }) => !(old?.kind === "theme" && old.theme === id)
		);
		const theme = pick(themes, random);
		if (theme) {
			return { kind: "theme", theme: theme.id };
		}
	}
	if (roll >= 1 - BLEND_CHANCE && old?.kind !== "blend") {
		return randomBlend(random);
	}
	const scene = pickNew(
		SCENES,
		({ id, kind }) => old?.kind === kind && old.id === id,
		random
	);
	return scene ?? randomBlend(random);
}

/** Random pieces among the items the member owns. */
function randomPieces(
	before: ThemeLook | undefined,
	owned: ReadonlySet<string>,
	random: Random
): ThemeLook["pieces"] {
	const pieces: ThemeLook["pieces"] = {};
	for (const kind of THEME_COVERS) {
		const mine = flairOfKind(kind).filter(({ id }) => owned.has(id));
		const old = before?.pieces[kind];
		const item =
			random() < PIECE_CHANCE
				? pickNew(mine, ({ id }) => id === old, random)
				: undefined;
		if (item) {
			pieces[kind] = item.id;
		}
	}
	return pieces;
}

/**
 * A whole look on `scene`, in one of the color sets of that scene, always easy
 * to read by day and by night.
 */
export function randomLook(
	scene: ThemeScene,
	sets: readonly ColorSet[],
	{ before, owned, random = Math.random }: SurpriseFrom
): ThemeLook {
	const colors = pick(sets, random) ?? SITE_COLORS;
	const other = pickNew(sets, (set) => set === colors, random) ?? colors;
	const { day, night } = withRandomExtras(colors, other, random);
	const accents = [day.button, night.button];
	const plain: ThemeLook = {
		day,
		motion: "none",
		night,
		pieces: randomPieces(before, owned, random),
		scene,
	};
	const page = withRandomLayout(withRandomCards(plain, before, random), random);
	const moving = withRandomEffects(
		withRandomMoves(page, random),
		before,
		accents,
		random
	);
	const finished = withRandomFinish(moving, accents, random);
	return readableLook(withRandomFonts(finished, before, random)).look;
}
