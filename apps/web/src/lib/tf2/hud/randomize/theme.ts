// The HUD's colours and fonts, dealt for the whole HUD (#1660). Both follow
// through to the panels that hold a colour or a font of their own, but never
// into a part the maker locked, and never over a font the maker uploaded.

import type {
	BuiltinFontId,
	FontRole,
	HudLayout,
	ThemeColour,
} from "@hype/tf-hud";

import {
	elementStyle,
	panelStyle,
	setColour,
	setFontStyle,
	setRoleFont,
	setSetting,
	setThemeColour,
} from "@/lib/tf2/hud/layout";
import { ROLE_DEFAULTS } from "@/lib/tf2/hud/look";
import {
	type Deal,
	GAME,
	gamePanels,
	type HudPart,
	isUpload,
	on,
	pickBuiltin,
	type Step,
} from "./deal";
import { PLAIN_TONE, toneFor } from "./ink";
import { type Mood, PALETTES, type Palette } from "./palettes";
import { numberOnCross } from "./room";

/** TF2's light tan, which its text and numbers are painted in. */
const TAN_LIGHT = "#ebe2ca";
/** Its dark tan, which the health number is painted in. */
const TAN_DARK = "#756b5e";

const wears = (layout: HudLayout, { numbers, text }: Palette) =>
	layout.theme.colours.numbers === numbers &&
	layout.theme.colours.text === text;

/** Another set of colours than the HUD has now, in this mood. */
export function dealPalette(
	layout: HudLayout,
	{ pick }: Deal["dice"],
	mood: Mood
): Palette {
	return pick(
		PALETTES.filter(
			(palette) =>
				!wears(layout, palette) &&
				(mood === "any" || palette.moods.includes(mood))
		)
	);
}

/**
 * The colours the HUD has now, for a roll that leaves them: one of ours, or
 * the maker's own with the rest filled in from a set of this mood.
 */
export function currentPalette(
	layout: HudLayout,
	dice: Deal["dice"],
	mood: Mood
): Palette {
	const ours = PALETTES.find((palette) => wears(layout, palette));
	const { ammoLow, healthBuffed, numbers, text, uberCharged } =
		layout.theme.colours;
	const base = ours ?? dealPalette(layout, dice, mood);
	return {
		...base,
		buffed: healthBuffed ?? base.buffed,
		low: ammoLow ?? base.low,
		numbers: numbers ?? TAN_LIGHT,
		text: text ?? TAN_LIGHT,
		uber: uberCharged ?? base.uber,
	};
}

/** The team coloured plates and what is written on each. */
const PLATES: readonly {
	element: string;
	inks: readonly (keyof Palette)[];
	owner: HudPart;
	parts: readonly string[];
}[] = [
	{
		element: "ammo",
		inks: ["numbers", "low"],
		owner: "ammo",
		parts: ["bg", "low"],
	},
	{ element: "metal", inks: ["numbers"], owner: "meters", parts: ["bg"] },
	{
		element: "itemMeter",
		inks: ["text"],
		owner: "meters",
		parts: ["bg"],
	},
	{ element: "uber", inks: ["text", "uber"], owner: "meters", parts: ["bg"] },
	{
		element: "flags",
		inks: ["numbers"],
		owner: "colours",
		parts: ["leftBg", "rightBg"],
	},
];

/** The labels and bars TF2 paints in a colour the theme does not reach. */
const LABELS: readonly {
	element: string;
	ink: "accent" | "text";
	part: string;
}[] = [
	{ element: "uber", ink: "text", part: "label" },
	{ element: "uber", ink: "accent", part: "meter" },
	{ element: "uber", ink: "accent", part: "meter1" },
	{ element: "uber", ink: "accent", part: "meter2" },
	{ element: "uber", ink: "accent", part: "meter3" },
	{ element: "uber", ink: "accent", part: "meter4" },
	{ element: "itemMeter", ink: "text", part: "label" },
	{ element: "itemMeter", ink: "accent", part: "meter" },
	{ element: "demoCharge", ink: "accent", part: "meter" },
];

/** Darkens a part's plates just enough to read what is written on them. */
export function tintPlates(
	layout: HudLayout,
	owner: HudPart,
	palette: Palette
): HudLayout {
	let next = layout;
	for (const { element, inks, parts } of PLATES.filter(
		(plate) => plate.owner === owner
	)) {
		const tone = toneFor(
			// The flag panel is nothing but the team colours, so it keeps them.
			owner === "colours" ? PLAIN_TONE : palette.tone,
			inks.map((ink) => String(palette[ink]))
		);
		for (const part of tone ? parts : []) {
			next = setColour(next, on(element, part), tone);
		}
	}
	return next;
}

export function paintLabels(layout: HudLayout, palette: Palette): HudLayout {
	return LABELS.reduce(
		(next, { element, ink, part }) =>
			setColour(next, on(element, part), palette[ink]),
		layout
	);
}

/** The numbers a part shows in the theme's colour, and its warning colours. */
const SHOWS: readonly {
	numbers: readonly (readonly [element: string, part: string])[];
	owner: HudPart;
	states: readonly ThemeColour[];
	/** TF2's own colour of the numbers. */
	tf2: string;
}[] = [
	{
		numbers: [["health", "value"]],
		owner: "health",
		states: ["healthBuffed", "healthLow"],
		tf2: TAN_DARK,
	},
	{
		numbers: [
			["ammo", "clip"],
			["ammo", "noClip"],
			["ammo", "reserve"],
		],
		owner: "ammo",
		states: ["ammoLow"],
		tf2: TAN_LIGHT,
	},
	{
		numbers: [["metal", "value"]],
		owner: "meters",
		states: ["uberCharged"],
		tf2: TAN_LIGHT,
	},
];

/**
 * A light number cannot be read on TF2's pale health cross, so one that is not
 * dealt again has to keep its colours there, as if it were locked.
 */
function staysOnCross(layout: HudLayout, { defaults, parts }: Deal): boolean {
	const health = gamePanels(layout, defaults).find(
		({ def }) => def.id === "health"
	);
	return !parts.has("health") && Boolean(health && numberOnCross(health));
}

/** New theme colours, but not for what a locked part shows. */
function keepShown(was: HudLayout, next: HudLayout, deal: Deal): HudLayout {
	const onCross = staysOnCross(was, deal);
	const { colours } = was.theme;
	let out = next;
	for (const { numbers, owner, states, tf2 } of SHOWS) {
		if (!(deal.keep.has(owner) || (owner === "health" && onCross))) {
			continue;
		}
		for (const state of states) {
			out = setThemeColour(out, state, colours[state]);
		}
		for (const [element, part] of numbers) {
			const target = on(element, part);
			out = setColour(
				out,
				target,
				panelStyle(was, target)?.colour ?? colours.numbers ?? tf2
			);
		}
	}
	return out;
}

export const rollColours: Step = (layout, deal) => {
	const { keep, palette } = deal;
	const painted: HudLayout = {
		...layout,
		theme: {
			...layout.theme,
			colours: {
				ammoLow: palette.low,
				healthBuffed: palette.buffed,
				healthLow: palette.low,
				numbers: palette.numbers,
				text: palette.text,
				uberCharged: palette.uber,
			},
		},
	};
	let next = tintPlates(keepShown(layout, painted, deal), "colours", palette);
	if (!keep.has("ammo")) {
		next = tintPlates(next, "ammo", palette);
	}
	return keep.has("meters")
		? next
		: paintLabels(tintPlates(next, "meters", palette), palette);
};

type FontSet = Readonly<Record<FontRole, BuiltinFontId>>;

/** Fonts that sit well together, and how often each set is dealt. */
const FONT_SETS: readonly (FontSet & { often: number })[] = [
	{ numbers: "tf2build", often: 3, small: "verdana", text: "tf2secondary" },
	{ numbers: "tf2secondary", often: 3, small: "verdana", text: "tf2secondary" },
	{ numbers: "tf2build", often: 2, small: "trebuchet", text: "trebuchet" },
	{ numbers: "trebuchet", often: 3, small: "trebuchet", text: "trebuchet" },
	{ numbers: "tf2build", often: 2, small: "tahoma", text: "tahoma" },
	{ numbers: "tahoma", often: 2, small: "tahoma", text: "tahoma" },
	{ numbers: "verdana", often: 1, small: "verdana", text: "tahoma" },
	{ numbers: "arial", often: 1, small: "arial", text: "arial" },
];

const ROLES: readonly FontRole[] = ["numbers", "small", "text"];

/** The font TF2 already has that a role is written in; none for an upload. */
function builtinOf(
	layout: HudLayout,
	role: FontRole
): BuiltinFontId | undefined {
	const id = layout.theme.fonts[role];
	if (!id) {
		return ROLE_DEFAULTS[role];
	}
	const source = layout.fonts.find((font) => font.id === id);
	return source?.kind === "builtin" ? source.builtin : undefined;
}

/** The panels and settings that name a font of their own, by its role. */
const WRITTEN: readonly {
	element: string;
	names: readonly string[];
	of: "parts" | "settings";
	owner: HudPart;
	role: FontRole;
}[] = [
	{
		element: "health",
		names: ["value"],
		of: "parts",
		owner: "health",
		role: "numbers",
	},
	{
		element: "ammo",
		names: ["clip", "reserve", "noClip"],
		of: "parts",
		owner: "ammo",
		role: "numbers",
	},
	{
		element: "metal",
		names: ["value"],
		of: "parts",
		owner: "meters",
		role: "numbers",
	},
	{
		element: "uber",
		names: ["label"],
		of: "parts",
		owner: "meters",
		role: "text",
	},
	{
		element: "itemMeter",
		names: ["label"],
		of: "parts",
		owner: "meters",
		role: "small",
	},
	{
		element: "damage",
		names: ["lastDamage"],
		of: "parts",
		owner: "damage",
		role: "numbers",
	},
	{
		element: "damage",
		names: ["font", "bigFont"],
		of: "settings",
		owner: "damage",
		role: "numbers",
	},
	{
		element: "killfeed",
		names: ["font"],
		of: "settings",
		owner: "killfeed",
		role: "small",
	},
];

/** Moves the panels that were written in a role's old font to its new one. */
function rewrite(
	was: HudLayout,
	next: HudLayout,
	keep: Deal["keep"]
): HudLayout {
	let out = next;
	for (const { element, names, of, role } of WRITTEN.filter(
		({ owner }) => !keep.has(owner)
	)) {
		const old = builtinOf(was, role);
		const oldIds = was.fonts
			.filter((source) => source.kind === "builtin" && source.builtin === old)
			.map(({ id }) => id);
		const font = builtinOf(next, role);
		for (const name of font ? names : []) {
			const style = elementStyle(out, GAME, element);
			const own =
				of === "parts" ? style?.parts?.[name]?.font : style?.settings?.[name];
			if (font && typeof own === "object" && oldIds.includes(own.font)) {
				const { id, layout } = pickBuiltin(out, font);
				out =
					of === "parts"
						? setFontStyle(layout, on(element, name), { ...own, font: id })
						: setSetting(layout, GAME, element, name, { ...own, font: id });
			}
		}
	}
	return out;
}

export const rollFonts: Step = (layout, { dice, keep }) => {
	const free = ROLES.filter(
		(role) => !isUpload(layout, layout.theme.fonts[role])
	);
	const others = FONT_SETS.filter((set) =>
		free.some((role) => set[role] !== builtinOf(layout, role))
	);
	if (others.length === 0) {
		return layout;
	}
	const dealt = dice.weighted(others, ({ often }) => often);
	let next = layout;
	for (const role of free) {
		if (dealt[role] === ROLE_DEFAULTS[role]) {
			next = setRoleFont(next, role, undefined);
		} else {
			const picked = pickBuiltin(next, dealt[role]);
			next = setRoleFont(
				picked.layout,
				role,
				picked.layout.fonts.find(({ id }) => id === picked.id)
			);
		}
	}
	return rewrite(layout, next, keep);
};
