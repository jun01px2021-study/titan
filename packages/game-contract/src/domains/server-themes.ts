// Domain contract: server-admin, the theme of the map each game server runs:
// its sky, light and fog (titantf/titan#330, titan-seasonal/themes.sp).
//
//   POST /themes/report           at every map start and after every change
//   GET  /themes/presets          the presets of staff (titantf/titan#1857)
//   POST /themes/presets/save     an admin in the game saves or changes one
//   POST /themes/presets/delete   ... or deletes one
//   POST /themes/every            ... or puts a theme on every server
//
// Staff choose a theme in the admin panel (Servers > Themes). The choice goes
// to the server as an `sm_theme` command, the same one `!themes` uses, and the
// server keeps it in its own file. This report is how the panel knows what is
// on and why.
import { z } from "zod";

import { SteamId64 } from "../common";
import { MapName } from "./maps";

/**
 * Who chose the theme a map has: nobody (the map's own look), an admin for
 * this map, the date (Twilight at New Year, before all others), the one saved
 * for this map, the one saved for every map of the server, or a player's
 * Weather Machine.
 */
export const THEME_FROM = [
	"nobody",
	"admin",
	"date",
	"map",
	"every",
	"item",
] as const;
export type ThemeFrom = (typeof THEME_FROM)[number];

/**
 * A theme by its name in the plugin (`night`). Not a fixed list, so a server
 * with a newer plugin can report a theme the website does not know yet.
 */
const ThemeName = z.string().regex(/^[a-z]{1,15}$/);

/** A choice: a theme, `none` (the map's own look), `random`, or "" for no choice. */
const ThemeChoice = z.string().regex(/^[a-z]{0,15}$/);

/** `POST /themes/report` (server token). Replaces the last report. */
export const ThemeReportBody = z.object({
	/** Saved for this map, every time it runs. */
	always: ThemeChoice,
	/** Saved for every map of the server. */
	every: ThemeChoice,
	from: z.enum(THEME_FROM),
	map: MapName,
	/** Chosen for the next map only. */
	next: ThemeChoice,
	/** The map is a night map by itself. */
	night: z.boolean(),
	/** Chosen for this map, until it ends. */
	now: ThemeChoice,
	/** What the map has now (`none`: its own look). */
	theme: ThemeName,
});
export type ThemeReportBody = z.infer<typeof ThemeReportBody>;

export const ThemeReportResponse = z.object({ ok: z.literal(true) });
export type ThemeReportResponse = z.infer<typeof ThemeReportResponse>;

// ---- presets (titantf/titan#1857) ----

const Hex = z.string().regex(/^#[0-9a-f]{6}$/, "Not a colour");
/** Off, light, normal or heavy. */
const Amount = z.number().int().min(0).max(3);

/**
 * How a map theme looks. The names of skies and colours are checked against
 * the lists of the website, so they are not fixed here.
 */
export const MapThemeLook = z.object({
	colors: z.string().regex(/^[a-z ]{0,23}$/),
	fog: z
		.object({
			color: Hex,
			/** Percent; 0 = the map's own fog. */
			density: z.number().int().min(0).max(30),
			end: z.number().int().min(1000).max(8000),
			/** Of the hills behind the map. */
			farColor: Hex,
			start: z.number().int().min(-200).max(7800),
		})
		.refine(
			(fog) => fog.start <= fog.end - 200,
			"The fog has to end behind its start"
		),
	/** 1 (very dark) to 9 (very bright); 6 is as the map was made. */
	light: z.number().int().min(1).max(9),
	sky: z.string().regex(/^[a-z0-9_]{1,31}$/),
	/** Of the colours, in percent. */
	strength: z.number().int().min(25).max(100),
	weather: z.object({
		fireflies: Amount,
		leaves: Amount,
		lightning: Amount,
		mist: Amount,
		rain: Amount,
		snow: Amount,
		wind: Amount,
	}),
});
export type MapThemeLook = z.infer<typeof MapThemeLook>;

/** The plugin keeps a title in 32 bytes. */
const TITLE_BYTES = 31;

/** The name of a preset for people. */
export const MapThemePresetTitle = z
	.string()
	.trim()
	.min(2)
	.max(24)
	.regex(
		/^[\p{L}\p{N} '&!.,+-]+$/u,
		"Use letters, numbers, spaces and simple marks"
	)
	.refine(
		(title) => new TextEncoder().encode(title).length <= TITLE_BYTES,
		"This name is too long for the game"
	);

/** The name of a preset for `sm_theme`. */
export const MapThemePresetName = ThemeName;

/** `GET /themes/presets`: every preset, for every server. */
export const MapThemePresetsResponse = z.object({
	presets: z.array(
		z.object({
			look: MapThemeLook,
			name: ThemeName,
			/** Another number after every change. */
			rev: z.number().int(),
			title: z.string(),
		})
	),
});
export type MapThemePresetsResponse = z.infer<typeof MapThemePresetsResponse>;

/**
 * `POST /themes/presets/save`: an admin in the game saves a mix. Without
 * `name` it is a new preset, which needs a title and a look; with it, that
 * preset gets the title or the look that is sent.
 */
export const MapThemePresetSaveBody = z.object({
	look: MapThemeLook.optional(),
	name: ThemeName.optional(),
	steamId: SteamId64,
	title: MapThemePresetTitle.optional(),
});
export type MapThemePresetSaveBody = z.infer<typeof MapThemePresetSaveBody>;
export const MapThemePresetSaveResponse = MapThemePresetsResponse.extend({
	/** The name of the preset that was saved. */
	saved: ThemeName,
});

/** `POST /themes/presets/delete`: answers with the presets that are left. */
export const MapThemePresetDeleteBody = z.object({
	name: ThemeName,
	steamId: SteamId64,
});

/** `POST /themes/every`: a theme, `none`, `random` or `auto` on every server. */
export const MapThemeEveryBody = z.object({
	steamId: SteamId64,
	theme: ThemeName,
});
export const MapThemeEveryResponse = z.object({
	/** How many servers get it. */
	servers: z.number().int(),
});
