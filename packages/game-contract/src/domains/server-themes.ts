// Domain contract: server-admin, the theme of the map each game server runs:
// its sky, light and fog (titantf/titan#330, titan-seasonal/themes.sp).
//
//   POST /themes/report   at every map start and after every change
//
// Staff choose a theme in the admin panel (Servers > Themes). The choice goes
// to the server as an `sm_theme` command, the same one `!themes` uses, and the
// server keeps it in its own file. This report is how the panel knows what is
// on and why.
import { z } from "zod";

import { MapName } from "./maps";

/**
 * Who chose the theme a map has: nobody (the map's own look), an admin for
 * this map, New Year's Eve, the one saved for this map, the one saved for
 * every map of the server, or a player's Weather Machine.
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
