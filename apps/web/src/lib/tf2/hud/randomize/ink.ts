// Whether a colour can be read where the HUD draws it: on TF2's team
// coloured plates, or straight over the game. The plates and the maps are
// measured from the pictures the board draws with.

import { contrastRatio, mix, type Rgb, toHex, toRgb } from "@/lib/contrast";

/** WCAG AA for text; the HUD's text holds to it on every panel. */
export const TEXT_CONTRAST = 4.5;
/** WCAG AA for large text, and for a mark that is not text. */
export const LARGE_CONTRAST = 3;

/** TF2's BLU and RED plates, and how much of the map they hide. */
const PLATES: readonly Rgb[] = [
	[81, 122, 151],
	[217, 60, 61],
];
const PLATE_COVER = 0.745;
/** A bright wall behind a plate, and the middle of a map. */
const BRIGHT_SCENE: Rgb = [160, 160, 160];
const SCENE: Rgb = [105, 105, 105];
/** TF2's black: the shadow and the outline around text over the game. */
const EDGE = "#2e2b2a";

export const PLAIN_TONE = "#ffffff";

/** A plate as it looks in game, its picture multiplied with a tone. */
function plateColour(plate: Rgb, tone: Rgb): Rgb {
	const tinted = plate.map(
		(value, at) => (value * (tone[at] ?? 255)) / 255
	) as Rgb;
	return mix(BRIGHT_SCENE, tinted, PLATE_COVER);
}

/** The contrast of a colour on TF2's plates with a tone, the worse team's. */
export function onPlate(ink: string, tone = PLAIN_TONE): number {
	return Math.min(
		...PLATES.map((plate) =>
			contrastRatio(toRgb(ink), plateColour(plate, toRgb(tone)))
		)
	);
}

/**
 * Whether text with a shadow or an outline reads over the game: clear
 * against its own dark edge, and light enough to stand off the map.
 */
export function overGame(ink: string, scene = LARGE_CONTRAST): boolean {
	return (
		contrastRatio(ink, EDGE) >= TEXT_CONTRAST &&
		contrastRatio(toRgb(ink), SCENE) >= scene
	);
}

const DARKEST = 0.1;
const STEP = 0.05;

/**
 * A plate tone in this hue that is just dark enough for every colour on it,
 * or nothing when a colour is too dark for any plate.
 */
export function toneFor(
	hue: string,
	inks: readonly string[]
): string | undefined {
	for (let light = 1; light >= DARKEST; light -= STEP) {
		const tone = toHex(mix([0, 0, 0], toRgb(hue), light));
		if (inks.every((ink) => onPlate(ink, tone) >= TEXT_CONTRAST)) {
			return tone;
		}
	}
}
