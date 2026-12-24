/**
 * The player's look: accent colour, dark depth, site theme, full width and the
 * navigation bar colour (lib/navbar.ts).
 *
 * Accents are the twelve themes of the old titan.tf site (same names, so the
 * account's setting `accent` carries over). The old default, "grey",
 * is Titan blue here, hype's default, and the team colours lead the list.
 * Each accent recolours the brand tokens only (`[data-accent]` in
 * @hype/ui globals.css, AA-checked in globals.contrast.test.ts) and sets the
 * team the 3D figures stand in (`accentTeam`).
 *
 * The look lives in one cookie, so the server can set the attributes on
 * <html> and the first paint already has it. A signed-in player's choice is
 * also saved to their account and follows them to every device
 * (components/site/look-sync.tsx).
 */
import {
	OWN_SITE_THEME,
	parseSiteTheme,
	type WornSiteThemeId,
} from "@hype/contracts/site-themes";

import { type NavbarChoice, navbarValue, parseNavbarValue } from "./navbar";

export const ACCENTS = [
	{ id: "titan", name: "Titan blue", team: "BLU", swatch: "bg-accent-titan" },
	{ id: "red", name: "Red", team: "RED", swatch: "bg-accent-red" },
	{ id: "yellow", name: "Yellow", team: "YLW", swatch: "bg-accent-yellow" },
	{ id: "green", name: "Green", team: "GRN", swatch: "bg-accent-green" },
	{ id: "cyan", name: "Cyan", team: null, swatch: "bg-accent-cyan" },
	{ id: "teal", name: "Teal", team: null, swatch: "bg-accent-teal" },
	{ id: "blue", name: "Cobalt", team: null, swatch: "bg-accent-blue" },
	{ id: "indigo", name: "Indigo", team: null, swatch: "bg-accent-indigo" },
	{ id: "purple", name: "Purple", team: null, swatch: "bg-accent-purple" },
	{ id: "pink", name: "Pink", team: null, swatch: "bg-accent-pink" },
	{ id: "orange", name: "Orange", team: null, swatch: "bg-accent-orange" },
	{ id: "brown", name: "Brown", team: null, swatch: "bg-accent-brown" },
] as const;

export type Accent = (typeof ACCENTS)[number]["id"];

/** The four TF2 team colours, for the small pickers in the rail and drawer. */
export const TEAM_ACCENTS = ACCENTS.filter((accent) => accent.team !== null);

export const DEFAULT_ACCENT: Accent = "titan";

/** A TF2 team a figure can stand in (the game has RED and BLU skins only). */
export type FigureTeam = "red" | "blu";

/**
 * The team a figure stands in under each accent until the player picks one
 * (the lobby figure on the server pages, the Wardrobe and Titan+ previews):
 * the warm accents stand in RED, the cool ones in BLU. So Titan blue, the
 * default, never shows the player in RED (#463).
 */
const FIGURE_TEAMS: Record<Accent, FigureTeam> = {
	titan: "blu",
	red: "red",
	yellow: "red",
	green: "blu",
	cyan: "blu",
	teal: "blu",
	blue: "blu",
	indigo: "blu",
	purple: "blu",
	pink: "red",
	orange: "red",
	brown: "red",
};

/** The team a figure stands in under `accent` (FIGURE_TEAMS). */
export function accentTeam(accent: Accent): FigureTeam {
	return FIGURE_TEAMS[accent] ?? "blu";
}

/**
 * "dim": the graphite dark page; "black": the full-black one (default);
 * "classic": Classic Titan, the blue slate of the old titan.tf site;
 * "navy": Navy, the dark blue page and cards.
 */
export type Depth = "black" | "dim" | "classic" | "navy";

/** A depth from the cookie or `<html data-depth>`; anything else is black. */
export function parseDepth(value: string | null | undefined): Depth {
	return value === "dim" || value === "classic" || value === "navy"
		? value
		: "black";
}

/** The low performance mode a viewer picked. */
export const LITE_MODES = ["auto", "on", "off"] as const;
export type LiteMode = (typeof LITE_MODES)[number];

export function parseLite(value: string | null | undefined): LiteMode {
	return LITE_MODES.find((mode) => mode === value) ?? "auto";
}

export interface Look {
	accent: Accent;
	depth: Depth;
	/**
	 * "Show other players' flair" (Settings, Profile flair). Off: other
	 * players' hats, frames, backdrops, nameplates, name styles, banners and
	 * effects are not drawn (`[data-flair-others="off"]`, components/flair);
	 * your own still shows to you. On the account, like the quiet look.
	 */
	flairOthers: boolean;
	/**
	 * "Full width" in Settings: every page uses the whole window instead of
	 * the centred column (`[data-full-width]` in src/site-looks.css). Saved on
	 * the account like the accent.
	 */
	fullWidth: boolean;
	/**
	 * Low performance mode (Settings, Theme): still pictures instead of 3D, no
	 * moving decorations, solid colours (`<html data-lite>`, read by
	 * lib/a11y.ts and the lite rules in the stylesheets). "auto" follows
	 * `liteAuto`. Kept in this browser: it is about the device.
	 */
	lite: LiteMode;
	/** What "auto" found: this device, or this page on it, is slow. */
	liteAuto: boolean;
	/** The navigation bar colour; null is the default nav (lib/navbar.ts). */
	navbar: NavbarChoice | null;
	/**
	 * "Menu beside the page" in Settings: the rail stands next to the centred
	 * column with its labels shown, not at the window's left edge
	 * (`[data-nav-dock]` in src/site-looks.css). On the account, like the
	 * quiet look.
	 */
	navDock: boolean;
	/**
	 * The quiet look: one narrow column, a rail of words, the system's own
	 * typeface and hairlines in place of filled cards (`[data-quiet]` in
	 * src/site-looks.css). On the account since #668; the cookie is this
	 * browser's copy.
	 */
	quiet: boolean;
	/**
	 * The site theme the player wears (titantf/titan#1784): the whole site in
	 * its colours and art (`[data-site-theme]`, @hype/ui styles/site-themes).
	 * It lies over the accent, the dark depth and the nav colour, which stay as
	 * they were picked for when it goes. Null: none, or one not launched.
	 * "own" is the player's own design (#1947), only together with its colours
	 * on <html> (OWN_SITE_PREFIX).
	 */
	siteTheme: WornSiteThemeId | null;
}

export const DEFAULT_LOOK: Look = {
	accent: DEFAULT_ACCENT,
	depth: "black",
	flairOthers: true,
	fullWidth: false,
	lite: "auto",
	liteAuto: false,
	navDock: false,
	navbar: null,
	quiet: false,
	siteTheme: null,
};

/**
 * What the properties of an own design worn on the whole website start with
 * (#1947). They are made in lib/site-own.ts and stand in the style of <html>.
 */
export const OWN_SITE_PREFIX = "--mine-";
export type OwnSiteStyle = Record<`--mine-${string}`, string>;

export const LOOK_COOKIE = "titan-look";
/** The cookie before accents: one of blu, red, ylw, grn. Still read. */
export const LEGACY_TEAM_COOKIE = "titan-team";
export const LOOK_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

const LEGACY_TEAMS: Record<string, Accent> = {
	blu: "titan",
	grn: "green",
	red: "red",
	ylw: "yellow",
};

export function parseAccent(value: string | null | undefined): Accent {
	return ACCENTS.find((accent) => accent.id === value)?.id ?? DEFAULT_ACCENT;
}

/** The account's `accent` (old site names) to an accent. */
export function accentFromAccount(theme: string | null | undefined): Accent {
	return theme === "grey" ? DEFAULT_ACCENT : parseAccent(theme);
}

/** An accent to the account's `accent`. */
export function accentToAccount(accent: Accent): string {
	return accent === DEFAULT_ACCENT ? "grey" : accent;
}

/**
 * The depth of an Appearance mode by its number (`dark` in lib/mode.ts: 0
 * system, 1 dark, 2 light, 3 lights out, 4 Classic Titan, 5 Navy).
 */
export function depthFromAccount(dark: number): Depth | null {
	if (dark === 1) {
		return "dim";
	}
	if (dark === 3) {
		return "black";
	}
	if (dark === 4) {
		return "classic";
	}
	if (dark === 5) {
		return "navy";
	}
	return null;
}

export function parseLook(
	value: string | null | undefined,
	legacyTeam?: string | null
): Look {
	if (!value) {
		return {
			...DEFAULT_LOOK,
			accent: LEGACY_TEAMS[legacyTeam ?? ""] ?? DEFAULT_ACCENT,
		};
	}
	const params = new URLSearchParams(value);
	return {
		accent: parseAccent(params.get("accent")),
		depth: parseDepth(params.get("depth")),
		flairOthers: params.get("noflair") !== "1",
		fullWidth: params.get("full") === "1",
		lite: parseLite(params.get("lite")),
		liteAuto: params.get("liteauto") === "1",
		navDock: params.get("dock") === "1",
		navbar: parseNavbarValue(params.get("nav"), params.get("navinv") === "1"),
		quiet: params.get("quiet") === "1",
		siteTheme: parseSiteTheme(params.get("site")),
	};
}

export function serializeLook(look: Look): string {
	const params = new URLSearchParams({ accent: look.accent });
	if (look.depth !== "black") {
		params.set("depth", look.depth);
	}
	if (look.fullWidth) {
		params.set("full", "1");
	}
	if (look.navDock) {
		params.set("dock", "1");
	}
	if (look.quiet) {
		params.set("quiet", "1");
	}
	// An own design's colours do not fit in the cookie, and it is nothing
	// without them.
	if (look.siteTheme && look.siteTheme !== OWN_SITE_THEME) {
		params.set("site", look.siteTheme);
	}
	if (!look.flairOthers) {
		params.set("noflair", "1");
	}
	if (look.lite !== "auto") {
		params.set("lite", look.lite);
	}
	if (look.liteAuto) {
		params.set("liteauto", "1");
	}
	if (look.navbar) {
		params.set("nav", navbarValue(look.navbar));
		if (look.navbar.inverse) {
			params.set("navinv", "1");
		}
	}
	return params.toString();
}

/** Whether a look is in low performance mode now. */
export const isLiteLook = ({ lite, liteAuto }: Look) =>
	lite === "on" || (lite === "auto" && liteAuto);

/**
 * The look in the game's panel: "auto" is low performance mode there, as the
 * game needs the computer (#1852). A pick of On or Off stays.
 */
export const ingameLook = (look: Look): Look =>
	look.lite === "auto" ? { ...look, liteAuto: true } : look;

/**
 * The attributes for <html>: none for the defaults. The nav colour's custom
 * properties go on its `style` (navbarProperties in lib/navbar.ts).
 */
export function lookAttributes(look: Look) {
	return {
		"data-accent": look.accent === DEFAULT_ACCENT ? undefined : look.accent,
		"data-depth": look.depth === "black" ? undefined : look.depth,
		"data-flair-others": look.flairOthers ? undefined : "off",
		"data-full-width": look.fullWidth ? "" : undefined,
		"data-lite": isLiteLook(look) ? "" : undefined,
		"data-lite-choice": look.lite === "auto" ? undefined : look.lite,
		"data-nav-dock": look.navDock ? "" : undefined,
		"data-navbar": look.navbar ? navbarValue(look.navbar) : undefined,
		"data-navbar-inverse": look.navbar?.inverse ? "" : undefined,
		"data-quiet": look.quiet ? "" : undefined,
		"data-site-theme": look.siteTheme ?? undefined,
	};
}
