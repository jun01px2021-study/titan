// The spec of a gradient (#1343) and its colours, apart from the titles that
// have a preset (./title-gradient): paints, painted items and name tags only
// need this, so their pages load no list of titles.
//
// "<mode> <period> <RRGGBB> <RRGGBB>...": what each part means is in
// ./title-gradient.
//
// Pure functions, no imports: web, native and the server import this file.

export const TITLE_GRADIENT_MODES = ["sweep", "pulse"] as const;
export type TitleGradientMode = (typeof TITLE_GRADIENT_MODES)[number];

/** Fewest and most colour stops (the game keeps at most 8 per player). */
export const TITLE_GRADIENT_MIN_STOPS = 2;
export const TITLE_GRADIENT_MAX_STOPS = 8;
/** Shortest and longest loop, in seconds. */
export const TITLE_GRADIENT_MIN_PERIOD = 2;
export const TITLE_GRADIENT_MAX_PERIOD = 30;
/** The loop of a spec without its own: the Titan+ title's 7 s. */
export const TITLE_GRADIENT_DEFAULT_PERIOD = 7;

export interface TitleGradient {
	mode: TitleGradientMode;
	/** Seconds of one loop through every stop. */
	period: number;
	/** "RRGGBB", upper case, the loop closing back on the first. */
	stops: readonly string[];
}

const HEX = /^#?([0-9a-f]{6})$/i;
const SPACES = /\s+/;

const isMode = (value: string): value is TitleGradientMode =>
	(TITLE_GRADIENT_MODES as readonly string[]).includes(value);

/** A gradient made valid: known mode, 2-8 colours, the period in range. */
export function titleGradient(
	mode: TitleGradientMode,
	stops: readonly string[],
	period: number = TITLE_GRADIENT_DEFAULT_PERIOD
): TitleGradient | null {
	const colours: string[] = [];
	for (const stop of stops) {
		const hex = HEX.exec(stop.trim())?.[1];
		if (!hex) {
			return null;
		}
		colours.push(hex.toUpperCase());
	}
	if (
		!isMode(mode) ||
		colours.length < TITLE_GRADIENT_MIN_STOPS ||
		colours.length > TITLE_GRADIENT_MAX_STOPS ||
		!Number.isFinite(period)
	) {
		return null;
	}
	const clamped = Math.min(
		TITLE_GRADIENT_MAX_PERIOD,
		Math.max(TITLE_GRADIENT_MIN_PERIOD, period)
	);
	return { mode, period: Math.round(clamped * 10) / 10, stops: colours };
}

/** The gradient of a spec ("sweep 7 9EFFEF D1FFD6"), null when it is not one. */
export function parseTitleGradient(
	spec: string | null | undefined
): TitleGradient | null {
	const [mode = "", period = "", ...stops] = (spec ?? "").trim().split(SPACES);
	if (!isMode(mode)) {
		return null;
	}
	const seconds = Number(period);
	return Number.isFinite(seconds) && period !== ""
		? titleGradient(mode, stops, seconds)
		: null;
}

/** The spec of a gradient: "sweep 7 9EFFEF D1FFD6". */
export const formatTitleGradient = (gradient: TitleGradient): string =>
	[gradient.mode, String(gradient.period), ...gradient.stops].join(" ");

/* ------------------------------- colour maths ------------------------------ */

type Rgb = [number, number, number];
type Lab = [number, number, number];

const toRgb = (hex: string): Rgb => [
	Number.parseInt(hex.slice(0, 2), 16),
	Number.parseInt(hex.slice(2, 4), 16),
	Number.parseInt(hex.slice(4, 6), 16),
];

const toHex = (rgb: Rgb): string =>
	rgb
		.map((c) =>
			Math.round(Math.min(255, Math.max(0, c)))
				.toString(16)
				.padStart(2, "0")
		)
		.join("")
		.toUpperCase();

const toLinear = (c: number): number => {
	const v = c / 255;
	return v <= 0.040_45 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};

const fromLinear = (v: number): number =>
	255 * (v <= 0.003_130_8 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

function toLab([r8, g8, b8]: Rgb): Lab {
	const r = toLinear(r8);
	const g = toLinear(g8);
	const b = toLinear(b8);
	const l = Math.cbrt(
		0.412_221_470_8 * r + 0.536_332_536_3 * g + 0.051_445_992_9 * b
	);
	const m = Math.cbrt(
		0.211_903_498_2 * r + 0.680_699_545_1 * g + 0.107_396_956_6 * b
	);
	const s = Math.cbrt(
		0.088_302_461_9 * r + 0.281_718_837_6 * g + 0.629_978_700_5 * b
	);
	return [
		0.210_454_255_3 * l + 0.793_617_785 * m - 0.004_072_046_8 * s,
		1.977_998_495_1 * l - 2.428_592_205 * m + 0.450_593_709_9 * s,
		0.025_904_037_1 * l + 0.782_771_766_2 * m - 0.808_675_766 * s,
	];
}

function fromLab([L, A, B]: Lab): Rgb {
	const l = (L + 0.396_337_777_4 * A + 0.215_803_757_3 * B) ** 3;
	const m = (L - 0.105_561_345_8 * A - 0.063_854_172_8 * B) ** 3;
	const s = (L - 0.089_484_177_5 * A - 1.291_485_548 * B) ** 3;
	return [
		fromLinear(4.076_741_662_1 * l - 3.307_711_591_3 * m + 0.230_969_929_2 * s),
		fromLinear(
			-1.268_438_004_6 * l + 2.609_757_401_1 * m - 0.341_319_396_5 * s
		),
		fromLinear(-0.004_196_086_3 * l - 0.703_418_614_7 * m + 1.707_614_701 * s),
	];
}

/** `from` to `to` at `part` (0..1), mixed in OKLab. Both "RRGGBB". */
export function mixTitleColours(
	from: string,
	to: string,
	part: number
): string {
	const a = toLab(toRgb(from));
	const b = toLab(toRgb(to));
	const t = Math.min(1, Math.max(0, part));
	return toHex(
		fromLab([
			a[0] + (b[0] - a[0]) * t,
			a[1] + (b[1] - a[1]) * t,
			a[2] + (b[2] - a[2]) * t,
		])
	);
}

/**
 * `count` colours worked out from a few picked ones (#1343, the item
 * designer's mythic name tags): evenly spaced along the loop through the
 * picks (closing back on the first, like every title gradient), mixed in
 * OKLab. One pick gives that colour `count` times. Picks that are not
 * "RRGGBB" are left out.
 */
export function blendTitleGradient(
	picks: readonly string[],
	count: number
): string[] {
	const colours = picks
		.map((pick) => HEX.exec(pick.trim())?.[1]?.toUpperCase())
		.filter((hex): hex is string => Boolean(hex));
	const n = Math.max(0, Math.floor(count));
	if (colours.length === 0 || n === 0) {
		return [];
	}
	const first = colours[0] as string;
	if (colours.length === 1) {
		return Array.from({ length: n }, () => first);
	}
	return Array.from({ length: n }, (_, i) => {
		const pos = (i / n) * colours.length;
		const index = Math.floor(pos);
		const from = colours[index % colours.length] as string;
		const to = colours[(index + 1) % colours.length] as string;
		return mixTitleColours(from, to, pos - index);
	});
}

/**
 * The colour of `gradient` at `time` seconds, `offset` (0 left .. 1 right)
 * across the word: the game's colour for a letter (shimmer.inc
 * Titan_GradientLetterColor), plain RGB steps between neighbouring stops.
 * A sweep's right edge shows what its left edge showed half a period before;
 * a pulse has one colour across the word.
 */
export function titleGradientColourAt(
	gradient: TitleGradient,
	time: number,
	offset = 0
): string {
	const spread = gradient.mode === "sweep" ? gradient.period / 2 : 0;
	const loops = (time - offset * spread) / gradient.period;
	const count = gradient.stops.length;
	const pos = (loops - Math.floor(loops)) * count;
	const index = Math.floor(pos) % count;
	const from = toRgb(gradient.stops[index] as string);
	const to = toRgb(gradient.stops[(index + 1) % count] as string);
	const part = pos - Math.floor(pos);
	return toHex([
		from[0] + (to[0] - from[0]) * part,
		from[1] + (to[1] - from[1]) * part,
		from[2] + (to[2] - from[2]) * part,
	]);
}

/**
 * The site's look of a gradient (web titles.css `.title-gradient`): the
 * strip, stops closing on the first so it tiles, and the loop, as custom
 * properties for the inline style, with the mode's class.
 */
export function titleGradientStyle(gradient: TitleGradient): {
	className: string;
	style: Record<string, string>;
} {
	const stops = [...gradient.stops, gradient.stops[0]].map((s) => `#${s}`);
	return {
		className: `title-gradient title-gradient--${gradient.mode}`,
		style: {
			"--title-gradient": `linear-gradient(90deg, ${stops.join(", ")})`,
			"--title-gradient-period": `${gradient.period}s`,
		},
	};
}
