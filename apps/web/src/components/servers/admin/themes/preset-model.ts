// The map theme presets on the staff pages (titantf/titan#1857): what a new
// mix starts from, what one choice in the editor changes, and a look in a few
// words. Unit-tested in preset-model.test.ts.
import {
	PLAIN_THEME_LOOK,
	SERVER_THEME_LOOKS,
	type ServerThemeFog,
	type ServerThemeLook,
	type ServerThemePreset,
	skyOf,
	THEME_AMOUNTS,
	THEME_COLORS,
	THEME_FOG_FLASH,
	THEME_LIGHTS,
	THEME_PRESET_TITLE_MAX,
	THEME_PRESET_TITLE_MIN,
	THEME_SKY_MAP,
	THEME_WEATHERS,
	type ThemeWeather,
} from "@hype/contracts/staff-server-theme-looks";

/** Skies the game draws itself, so there is no picture to show. */
const NO_PICTURE = new Set([THEME_SKY_MAP, "sky_halloween"]);

export const hasSkyPicture = (sky: string): boolean =>
	!NO_PICTURE.has(sky) && skyOf(sky) !== undefined;

/** The look of a theme or a preset; the map as it was made for anything else. */
export function startLook(
	from: string,
	presets: readonly ServerThemePreset[]
): ServerThemeLook {
	const preset = presets.find(({ name }) => name === from);
	if (preset) {
		return preset.look;
	}
	return Object.hasOwn(SERVER_THEME_LOOKS, from)
		? (SERVER_THEME_LOOKS[from] ?? PLAIN_THEME_LOOK)
		: PLAIN_THEME_LOOK;
}

/** Another amount of one weather. Lightning is a glow in the fog, so it needs some. */
export function withWeather(
	look: ServerThemeLook,
	key: ThemeWeather,
	amount: number
): ServerThemeLook {
	const weather = { ...look.weather, [key]: amount };
	const density =
		weather.lightning > 0
			? Math.max(look.fog.density, THEME_FOG_FLASH)
			: look.fog.density;
	return { ...look, fog: { ...look.fog, density }, weather };
}

/** One colour for the fog near and far. */
export const withFogColor = (
	fog: ServerThemeFog,
	color: string
): ServerThemeFog => ({ ...fog, color, farColor: color });

/** The part of the way to its end where the fog starts. */
const FOG_START = 0.05;

export const withFogEnd = (
	fog: ServerThemeFog,
	end: number
): ServerThemeFog => ({ ...fog, end, start: Math.round(end * FOG_START) });

/** The steps to choose from, with the value that is set if it is not a step. */
export const stepsWith = (
	steps: readonly number[],
	current: number
): number[] =>
	steps.includes(current)
		? [...steps]
		: [...steps, current].sort((a, b) => a - b);

const AS_THE_MAP = 6;
const NORMAL = 2;

function weatherText(look: ServerThemeLook): string[] {
	return THEME_WEATHERS.filter(({ key }) => look.weather[key] > 0).map(
		({ key, title }) => {
			const amount = look.weather[key];
			const name = title.toLowerCase();
			return amount === NORMAL
				? name
				: `${(THEME_AMOUNTS[amount] ?? "").toLowerCase()} ${name}`;
		}
	);
}

/** "Ghost Town night, very dark, night colours, fog, heavy rain". */
export function lookText(look: ServerThemeLook): string {
	const colors = THEME_COLORS.find(({ name }) => name === look.colors);
	const parts = [
		look.sky === THEME_SKY_MAP ? "" : (skyOf(look.sky)?.title ?? ""),
		look.light === AS_THE_MAP
			? ""
			: (THEME_LIGHTS[look.light - 1] ?? "").toLowerCase(),
		look.colors && colors ? `${colors.title.toLowerCase()} colours` : "",
		look.fog.density > 0 ? "fog" : "",
		...weatherText(look),
	].filter(Boolean);
	const text = parts.join(", ") || "as the map was made";
	return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
}

const TITLE_MARKS = /^[\p{L}\p{N} '&!.,+-]+$/u;

/** Why a name cannot be used; null = it can. */
export function titleProblem(title: string): string | null {
	const text = title.trim();
	if (text.length < THEME_PRESET_TITLE_MIN) {
		return `Give it a name of at least ${THEME_PRESET_TITLE_MIN} characters.`;
	}
	if (text.length > THEME_PRESET_TITLE_MAX) {
		return `Use at most ${THEME_PRESET_TITLE_MAX} characters.`;
	}
	return TITLE_MARKS.test(text)
		? null
		: "Use letters, numbers, spaces and simple marks.";
}
