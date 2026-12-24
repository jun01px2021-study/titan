// The cards, moves and layout of a look in the theme designer (#1835): their
// names, what a card style starts from, and how they go on a look. No React.
import type { ThemeLook } from "@hype/contracts/theme-look";
import type {
	CardStyle,
	ThemeCards,
	ThemeLayout,
	ThemeLayoutPart,
	ThemeMovePart,
	ThemeMoves,
} from "@hype/contracts/theme-parts";

type Names<Choice extends string> = readonly { id: Choice; name: string }[];

/** The choice that leaves a part of the profile as it always was. */
export const USUAL = "usual";

/** Every style with the amounts it starts from. */
export const CARD_LOOKS: readonly { name: string; start: ThemeCards }[] = [
	{
		name: "Solid",
		start: {
			alpha: 100,
			blur: 0,
			border: 1,
			corners: 16,
			page: 100,
			shadow: 20,
			style: "solid",
		},
	},
	{
		name: "Glass",
		start: {
			alpha: 45,
			blur: 14,
			border: 1,
			corners: 22,
			page: 55,
			shadow: 40,
			style: "glass",
		},
	},
	{
		name: "Paper",
		start: {
			alpha: 100,
			blur: 0,
			border: 1,
			corners: 3,
			page: 100,
			shadow: 25,
			style: "paper",
		},
	},
	{
		name: "Metal",
		start: {
			alpha: 100,
			blur: 0,
			border: 2,
			corners: 6,
			page: 100,
			shadow: 50,
			style: "metal",
		},
	},
	{
		name: "Outline",
		start: {
			alpha: 0,
			blur: 6,
			border: 2,
			corners: 12,
			page: 85,
			shadow: 0,
			style: "outline",
		},
	},
];

export const MOVE_NAMES: {
	readonly [Part in ThemeMovePart]: {
		choices: Names<NonNullable<ThemeMoves[Part]>>;
		label: string;
	};
} = {
	button: {
		choices: [
			{ id: "lift", name: "Lift" },
			{ id: "grow", name: "Grow" },
			{ id: "glow", name: "Glow" },
			{ id: "shine", name: "Shine" },
			{ id: "press", name: "Press" },
		],
		label: "Button under the pointer",
	},
	card: {
		choices: [
			{ id: "lift", name: "Lift" },
			{ id: "grow", name: "Grow" },
			{ id: "glow", name: "Glow" },
			{ id: "tilt", name: "Tilt" },
			{ id: "shine", name: "Shine" },
			{ id: "edge", name: "Edge" },
		],
		label: "Card under the pointer",
	},
	entrance: {
		choices: [
			{ id: "fade", name: "Fade" },
			{ id: "rise", name: "Rise" },
			{ id: "drop", name: "Drop" },
			{ id: "slide", name: "Slide" },
			{ id: "zoom", name: "Zoom" },
			{ id: "unfold", name: "Unfold" },
			{ id: "swing", name: "Swing" },
			{ id: "focus", name: "Focus" },
		],
		label: "When your profile opens",
	},
};

/** In the order they are shown, with the usual one where it belongs. */
export const LAYOUT_NAMES: {
	readonly [Part in ThemeLayoutPart]: {
		choices: Names<NonNullable<ThemeLayout[Part]> | typeof USUAL>;
		label: string;
	};
} = {
	banner: {
		choices: [
			{ id: "none", name: "None" },
			{ id: "slim", name: "Slim" },
			{ id: USUAL, name: "Medium" },
			{ id: "tall", name: "Tall" },
			{ id: "full", name: "Huge" },
		],
		label: "Banner",
	},
	place: {
		choices: [
			{ id: USUAL, name: "Left" },
			{ id: "center", name: "Center" },
			{ id: "right", name: "Right" },
		],
		label: "Place of your picture",
	},
	shape: {
		choices: [
			{ id: USUAL, name: "Round" },
			{ id: "rounded", name: "Rounded" },
			{ id: "square", name: "Square" },
			{ id: "hexagon", name: "Hexagon" },
			{ id: "octagon", name: "Octagon" },
			{ id: "diamond", name: "Diamond" },
			{ id: "shield", name: "Shield" },
		],
		label: "Shape of your picture",
	},
};

/** The look with these cards; undefined: the plain ones. */
export function withCards(
	{ cards: _old, ...look }: ThemeLook,
	cards: ThemeCards | undefined
): ThemeLook {
	return cards ? { ...look, cards } : look;
}

/** The cards in another style. The same style again keeps what was set. */
export function cardsIn(
	style: CardStyle,
	now: ThemeCards | undefined
): ThemeCards | undefined {
	return now?.style === style
		? now
		: CARD_LOOKS.find(({ start }) => start.style === style)?.start;
}

/** `now` with one part set, or left out; undefined once nothing is set. */
function setPart<Choices extends object, Part extends keyof Choices>(
	now: Choices | undefined,
	part: Part,
	choice: Choices[Part] | undefined
): Choices | undefined {
	const { [part]: _old, ...rest } = now ?? ({} as Choices);
	const next = choice ? { ...rest, [part]: choice } : rest;
	return Object.keys(next).length > 0 ? (next as Choices) : undefined;
}

/** The look with one part of the layout set; undefined leaves it as usual. */
export function withLayout<Part extends ThemeLayoutPart>(
	{ layout: old, ...look }: ThemeLook,
	part: Part,
	choice: ThemeLayout[Part] | undefined
): ThemeLook {
	const layout = setPart(old, part, choice);
	return layout ? { ...look, layout } : look;
}

/** The look with one move set; undefined leaves the part still. */
export function withMove<Part extends ThemeMovePart>(
	{ moves: old, ...look }: ThemeLook,
	part: Part,
	choice: ThemeMoves[Part] | undefined
): ThemeLook {
	const moves = setPart(old, part, choice);
	return moves ? { ...look, moves } : look;
}
