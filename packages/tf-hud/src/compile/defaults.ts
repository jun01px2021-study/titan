// Where TF2 puts every catalogue element by default: what the builder draws
// before the user moves anything, read from the same base the compiler uses,
// with the scheme font and colour each panel names resolved.

import type { HudBase } from "../base/base-dir";
import { claimedPanels, HUD_SCREENS, partFile } from "../catalogue";
import type {
	ElementDef,
	PanelDef,
	PanelRef,
	ScreenId,
} from "../catalogue/types";
import { findBlock, findValue } from "../vdf/model";
import { BaseView } from "./base-view";
import { type SchemeFontDefaults, SchemeLookup } from "./scheme-defaults";

const KEYS = [
	"xpos",
	"ypos",
	"wide",
	"tall",
	"visible",
	"font",
	"fgcolor",
	"bgcolor_override",
	"textAlignment",
	"image",
	"zpos",
] as const;

export type PanelDefaults = Partial<Record<(typeof KEYS)[number], string>> & {
	/** `fgcolor` as "R G B A", a scheme colour name resolved. */
	colour?: string;
	/** `bgcolor_override` as "R G B A": the colour a plain panel fills with. */
	background?: string;
	/** The scheme font that `font` names. */
	face?: SchemeFontDefaults;
	/** The label's shadow: the same text in a second panel, a little lower. */
	shadow?: PanelDefaults;
};

/** A setting as TF2 sets it, with a colour or font name resolved. */
export interface SettingDefaults {
	colour?: string;
	face?: SchemeFontDefaults;
	value: string;
}

export interface ElementDefaults extends PanelDefaults {
	parts: Record<string, PanelDefaults>;
	/** Only the settings TF2's files set; the others keep the game's built in value. */
	settings: Record<string, SettingDefaults>;
}

export type HudDefaults = Record<ScreenId, Record<string, ElementDefaults>>;

type KeyReader = (key: string) => string | undefined;

/**
 * The block of keys TF2 uses in a Casual or Competitive match. The board shows
 * a match, so these win: the top bar's frame, the small round timer.
 */
const MATCH = "if_match";

/**
 * A panel's keys: from TF2's file, or the keys the catalogue creates it with.
 * The game mode block (`mode`, else if_match) wins over the panel's own keys.
 */
function panelKeys(
	base: BaseView,
	ref: PanelRef,
	create: Readonly<Record<string, string>> | undefined,
	mode = MATCH
): KeyReader | undefined {
	if (create) {
		return (key) => create[key];
	}
	const panel = base.panel(ref);
	if (!panel) {
		return;
	}
	const match = findBlock(panel, mode);
	return (key) => (match && findValue(match, key)) ?? findValue(panel, key);
}

/** vgui draws a label whose file names no font in the scheme's "Default" font. */
const LABEL = /label$/i;
const LABEL_FONT = "Default";

/** A shadow has no shadow of its own. */
const SHADOW: Pick<PanelDef, "create" | "mode" | "shadow"> = {};

function read(
	base: BaseView,
	scheme: SchemeLookup,
	ref: PanelRef,
	def: Pick<PanelDef, "create" | "mode" | "shadow">
): PanelDefaults | undefined {
	const keys = panelKeys(base, ref, def.create, def.mode);
	if (!keys) {
		return;
	}
	const values: PanelDefaults = {};
	for (const key of KEYS) {
		const value = keys(key);
		if (value !== undefined) {
			values[key] = value;
		}
	}
	const fontName =
		values.font ??
		(LABEL.test(keys("ControlName") ?? "") ? LABEL_FONT : undefined);
	const face = fontName && scheme.font(ref.file, fontName);
	const colour = values.fgcolor && scheme.colour(ref.file, values.fgcolor);
	const background =
		values.bgcolor_override && scheme.colour(ref.file, values.bgcolor_override);
	const shadow =
		def.shadow &&
		read(base, scheme, { file: ref.file, panel: def.shadow }, SHADOW);
	return {
		...values,
		...(face ? { face } : {}),
		...(colour ? { colour } : {}),
		...(background ? { background } : {}),
		...(shadow ? { shadow } : {}),
	};
}

function settings(
	base: BaseView,
	scheme: SchemeLookup,
	def: ElementDef
): Record<string, SettingDefaults> {
	const out: Record<string, SettingDefaults> = {};
	for (const setting of def.settings) {
		const ref = setting.targets?.[0] ?? def;
		const create = setting.targets ? undefined : def.create;
		const value = panelKeys(base, ref, create, def.mode)?.(setting.key);
		if (value === undefined) {
			continue;
		}
		const colour =
			setting.type === "colour" ? scheme.colour(ref.file, value) : undefined;
		const face =
			setting.type === "font" ? scheme.font(ref.file, value) : undefined;
		out[setting.id] = {
			value,
			...(colour ? { colour } : {}),
			...(face ? { face } : {}),
		};
	}
	return out;
}

/** The default keys of every element and part, as TF2 reads them on Windows. */
export function describeDefaults(hudBase: HudBase): HudDefaults {
	const base = new BaseView(hudBase);
	const scheme = new SchemeLookup(base);
	const out = {} as HudDefaults;
	for (const screen of HUD_SCREENS) {
		const elements: Record<string, ElementDefaults> = {};
		for (const def of screen.elements) {
			const parts: Record<string, PanelDefaults> = {};
			for (const part of def.parts) {
				const ref = { file: partFile(def, part), panel: part.panel };
				parts[part.id] = read(base, scheme, ref, part) ?? {};
			}
			elements[def.id] = {
				...read(base, scheme, def, def),
				parts,
				settings: settings(base, scheme, def),
			};
		}
		out[screen.id] = elements;
	}
	return out;
}

/**
 * Catalogue panels the base does not have, as "file: path" lines. Empty when
 * the catalogue matches this TF2 patch; a test keeps it that way.
 */
export function missingPanels(hudBase: HudBase): string[] {
	const base = new BaseView(hudBase);
	return HUD_SCREENS.flatMap((screen) => screen.elements)
		.flatMap(claimedPanels)
		.filter(({ owner, ref }) => !(owner.create || base.panel(ref)))
		.map(({ ref }) => `${ref.file}: ${ref.panel.join("/")}`);
}
