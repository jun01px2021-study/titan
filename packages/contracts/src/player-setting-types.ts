/**
 * The shape of a player setting and the sections they are shown in, for the
 * list in `player-settings.ts` (which re-exports them), and the chat prefixes.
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
	/** Only offered while another setting of the list has this value. */
	shownWhen?: { key: string; value: boolean | number | string };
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

/** What a player may show in front of their name in game chat, from -1. */
export const CHAT_PREFIXES: readonly SettingOption<number>[] = [
	{ label: "None", value: -1 },
	{ label: "Random", value: 0 },
	{ label: "Level Tier", value: 1 },
	{ label: "Level", value: 2 },
	{ label: "XP", value: 3 },
	{ label: "Rank", value: 4 },
	{ label: "National Rank", value: 5 },
	{ label: "Credits", value: 6 },
	{ label: "Gems", value: 7 },
	{ label: "Kills", value: 8 },
	{ label: "Assists", value: 9 },
	{ label: "Deaths", value: 10 },
	{ label: "Rounds Won", value: 11 },
	{ label: "Kill-Death Ratio", value: 12 },
	{ label: "Robot Kills", value: 13 },
	{ label: "Robot Assists", value: 14 },
	{ label: "Robot Deaths", value: 15 },
	{ label: "Robot Kill-Death Ratio", value: 16 },
	{ label: "2 Letter Country Code", value: 17 },
	{ label: "3 Letter Country Code", value: 18 },
	{ label: "YouTuber", value: 19 },
	{ label: "Twitch Streamer", value: 20 },
	{ access: "plus", label: "Titan+", value: 21 },
	{ access: "mod", label: "Staff", value: 22 },
	{ access: "mod", label: "Mod", value: 23 },
	{ access: "admin", label: "Admin", value: 24 },
	{ access: "root", label: "Developer", value: 25 },
	// Everyone may pick it; the tag shows for a Contributor, "I ♥ Contributors"
	// for the rest, like YouTuber (#814, #1342).
	{ label: "Contributor", value: 26 },
];
