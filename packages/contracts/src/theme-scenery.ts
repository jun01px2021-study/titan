// What a member's own profile theme (#1835) puts over its scene: the finish of
// the picture (blur, darkness, a tint, a pattern, depth) and the moving
// effects. The lists with names are in ./theme-scenes and ./theme-effects, for
// the designer and the API only; every page that draws a player reads this
// file.

const HEX_RE = /^#[0-9a-f]{6}$/;
/** The id of a drawn scene, a pattern or an effect. */
const ID_RE = /^[a-z][a-z0-9-]{0,23}$/;

export interface ThemePattern {
	/** How strong it is, in percent. */
	amount: number;
	color: string;
	id: string;
	/** Percent of the size it was drawn at. */
	size: number;
}

export interface ThemeTint {
	amount: number;
	color: string;
}

/** Changes to the picture of a scene. A part left out changes nothing. */
export interface ThemeFinish {
	/** Blur in pixels. */
	blur?: number;
	/** How much darker, in percent. */
	dark?: number;
	/** How far the scene follows the pointer, in percent. */
	depth?: number;
	pattern?: ThemePattern;
	tint?: ThemeTint;
}

/** One moving effect over the scene (./theme-effects). */
export interface ThemeEffect {
	amount: number;
	/** The effect's own colours when left out. */
	color?: string;
	/** Where it goes, in degrees: 0 is up, 90 is to the right. */
	direction: number;
	id: string;
	size: number;
	speed: number;
}

type Range = readonly [min: number, max: number];

/** Least and most, so that a page stays calm enough to read. */
export const THEME_FINISH_LIMITS = {
	blur: [0, 20],
	dark: [0, 80],
	depth: [0, 100],
	pattern: [5, 100],
	patternSize: [50, 300],
	tint: [5, 90],
} as const satisfies Record<string, Range>;
export const THEME_EFFECT_LIMITS = {
	amount: [10, 100],
	direction: [0, 359],
	size: [50, 200],
	speed: [25, 200],
} as const satisfies Record<string, Range>;

/** As many effects as move at once. */
export const THEME_EFFECTS_MAX = 2;
/** The depth of a drawn scene until the member sets another. */
export const DRAWN_DEPTH = 50;

/** A drawn scene, from the back to the front. */
export const SCENE_LAYERS = ["back", "far", "mid", "near"] as const;
export type SceneLayer = (typeof SCENE_LAYERS)[number];

/** One layer of a drawn scene (apps/web/public). */
export const sceneLayerPath = (
	id: string,
	layer: SceneLayer,
	time: "day" | "night"
): string => `/themes/scenes/${id}/${layer}-${time}.svg`;
/** The small picture of a drawn scene. */
export const sceneThumbPath = (id: string, time: "day" | "night"): string =>
	`/themes/scenes/${id}/thumb-${time}.webp`;
/** The tile of a pattern, drawn 48 pixels wide. */
export const patternPath = (id: string): string => `/themes/patterns/${id}.svg`;
export const PATTERN_TILE = 48;

export const isSceneryId = (raw: unknown): raw is string =>
	typeof raw === "string" && ID_RE.test(raw);

const isHex = (raw: unknown): raw is string =>
	typeof raw === "string" && HEX_RE.test(raw);

const whole = (raw: unknown, [min, max]: Range): raw is number =>
	Number.isInteger(raw) && (raw as number) >= min && (raw as number) <= max;

type Raw = Record<string, unknown>;

function cleanPattern(raw: unknown): ThemePattern | undefined {
	const { amount, color, id, size } = (raw ?? {}) as Raw;
	return isSceneryId(id) &&
		isHex(color) &&
		whole(amount, THEME_FINISH_LIMITS.pattern) &&
		whole(size, THEME_FINISH_LIMITS.patternSize)
		? { amount, color, id, size }
		: undefined;
}

function cleanTint(raw: unknown): ThemeTint | undefined {
	const { amount, color } = (raw ?? {}) as Raw;
	return isHex(color) && whole(amount, THEME_FINISH_LIMITS.tint)
		? { amount, color }
		: undefined;
}

/** A stored finish cleaned to what can be drawn; undefined when it is empty. */
export function cleanFinish(raw: unknown): ThemeFinish | undefined {
	const { blur, dark, depth, pattern, tint } = (raw ?? {}) as Raw;
	const finish: ThemeFinish = {};
	if (blur !== 0 && whole(blur, THEME_FINISH_LIMITS.blur)) {
		finish.blur = blur;
	}
	if (dark !== 0 && whole(dark, THEME_FINISH_LIMITS.dark)) {
		finish.dark = dark;
	}
	if (whole(depth, THEME_FINISH_LIMITS.depth)) {
		finish.depth = depth;
	}
	const goodPattern = cleanPattern(pattern);
	if (goodPattern) {
		finish.pattern = goodPattern;
	}
	const goodTint = cleanTint(tint);
	if (goodTint) {
		finish.tint = goodTint;
	}
	return Object.keys(finish).length > 0 ? finish : undefined;
}

function cleanEffect(raw: unknown): ThemeEffect | undefined {
	const { amount, color, direction, id, size, speed } = (raw ?? {}) as Raw;
	return isSceneryId(id) &&
		whole(amount, THEME_EFFECT_LIMITS.amount) &&
		whole(direction, THEME_EFFECT_LIMITS.direction) &&
		whole(size, THEME_EFFECT_LIMITS.size) &&
		whole(speed, THEME_EFFECT_LIMITS.speed)
		? {
				amount,
				...(isHex(color) && { color }),
				direction,
				id,
				size,
				speed,
			}
		: undefined;
}

/** Stored effects cleaned: each one once, and no more than two. */
export function cleanEffects(raw: unknown): ThemeEffect[] | undefined {
	const effects: ThemeEffect[] = [];
	for (const item of Array.isArray(raw) ? raw : []) {
		const effect = cleanEffect(item);
		if (
			effect &&
			effects.length < THEME_EFFECTS_MAX &&
			effects.every(({ id }) => id !== effect.id)
		) {
			effects.push(effect);
		}
	}
	return effects.length > 0 ? effects : undefined;
}
