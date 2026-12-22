/**
 * The shape of a player setting and the sections they are shown in, for the
 * list in `player-settings.ts` (which re-exports all of it).
 *
 * No imports: client code loads this file (zod-free.test.ts).
 */

/** Where a setting does something. */
export type SettingSurface = "game" | "launcher" | "site";

/** Who may change a setting, or pick one of its options. Staff count as Titan+. */
export type SettingAccess = "admin" | "everyone" | "mod" | "plus" | "root";

export type SettingSectionId =
	| "badges"
	| "center"
	| "chat"
	| "general"
	| "hud"
	| "items"
	| "launcher"
	| "look"
	| "notifications"
	| "plus"
	| "privacy"
	| "right"
	| "sounds";

export interface SettingOption<V extends number | string = number | string> {
	/** Left out when everyone may pick it. */
	access?: SettingAccess;
	label: string;
	value: V;
}

interface Common {
	access: SettingAccess;
	description?: string;
	label: string;
	section: SettingSectionId;
	usedBy: readonly SettingSurface[];
}

interface BooleanKind {
	default: boolean;
	/** The stored value says "hide" or "mute": draw the switch on when it is false. */
	inverted?: boolean;
	/**
	 * The default changed after the database had filled in the old one, so a
	 * stored value counts only with its write time (every write stamps it).
	 */
	needsStamp?: boolean;
	/** Only does something during a seasonal event. */
	seasonal?: boolean;
	type: "boolean";
}

interface IntegerKind {
	default: number;
	max: number;
	min: number;
	step: number;
	type: "integer";
	unit: "%" | "";
}

interface ChoiceKind<V extends number | string = number | string> {
	default: V;
	options: readonly SettingOption<V>[];
	type: "choice";
}

/** Six hex digits without `#` (`alpha`: or eight, RRGGBBAA), or empty for the normal colour. */
interface ColourKind {
	alpha?: boolean;
	default: string;
	type: "colour";
}

/** One line of text without control characters. */
interface TextKind {
	default: string;
	maxLength: number;
	type: "text";
}

export type PlayerSetting = Common & { key: string } & (
		| BooleanKind
		| ChoiceKind
		| ColourKind
		| IntegerKind
		| TextKind
	);

/** Sections in the order they are shown. */
export const PLAYER_SETTING_SECTIONS: readonly {
	id: SettingSectionId;
	title: string;
}[] = [
	{ id: "general", title: "General" },
	{ id: "hud", title: "Hud" },
	{ id: "center", title: "Center Panel" },
	{ id: "right", title: "Right Panel" },
	{ id: "chat", title: "Chat" },
	{ id: "notifications", title: "Notifications" },
	{ id: "items", title: "Items" },
	{ id: "sounds", title: "Sounds" },
	{ id: "plus", title: "Titan+" },
	{ id: "look", title: "Look and Feel" },
	{ id: "privacy", title: "Privacy" },
	{ id: "badges", title: "Badges" },
	{ id: "launcher", title: "Launcher" },
];
