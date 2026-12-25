// The Maniac titles (#779): titles for the players with the most active time
// in the last days. One per game mode the servers run, one per class, and one
// for the most active players overall.
//
// The game servers count active seconds as `playtime:active:<mode>:<class>`
// (titan-players/playtime.sp). `<mode>` is an id of ./game-modes.ts, `orange`
// on an Orange server, or `none`. The API stores those raw ids, so which mode
// belongs to which title can change here without touching what was counted.
//
// Pure data and functions: web, native and the server import this file.
import { GAME_MODES } from "./game-modes";
import { earnedTitleKey, MANIAC_TITLE_PREFIX } from "./title-keys";

/** The mode id the servers send on an Orange server; not a mode file. */
export const ORANGE_MODE = "orange";
/** The title of the most active players over every mode and class. */
export const OVERALL_MANIAC_ID = "titan";

/** One colour for all of them: on the site, in game and in Discord. */
export const MANIAC_COLOR = "FF6A3D";

export const MANIAC_KINDS = ["overall", "mode", "class"] as const;
export type ManiacKind = (typeof MANIAC_KINDS)[number];

export interface ManiacTitle {
	/** "orange", "mvm", "scout", "titan": also the name in a Discord rule. */
	id: string;
	/** Its title key: "leaderboard.maniac.orange". */
	key: string;
	kind: ManiacKind;
	/** "Orange Maniac". */
	name: string;
}

/** The nine classes, as the servers name them, with their names in words. */
const CLASS_NAMES: Readonly<Record<string, string>> = {
	demoman: "Demoman",
	engineer: "Engineer",
	heavy: "Heavy",
	medic: "Medic",
	pyro: "Pyro",
	scout: "Scout",
	sniper: "Sniper",
	soldier: "Soldier",
	spy: "Spy",
};

/**
 * Modes that count for another title than their own. Null: they have none. A
 * holiday mode is what the map is dressed as, not something to be a maniac of.
 */
const MODE_TITLES: Readonly<Record<string, string | null>> = {
	halloween: null,
	"slender-fortress": "slender",
	"super-zombie-fortress": "zombie",
	winter: null,
	x1000: ORANGE_MODE,
	"zombie-mod": "zombie",
};

/** Names the issue gives, where the mode's own name says something else. */
const TITLE_NAMES: Readonly<Record<string, string>> = {
	freakfortress: "Freak Fortress",
	[ORANGE_MODE]: "Orange",
	slender: "Slender",
	zombie: "Zombie",
};

const maniac = (kind: ManiacKind, id: string, name: string): ManiacTitle => ({
	id,
	key: earnedTitleKey("leaderboard", "maniac", id),
	kind,
	name: `${name} Maniac`,
});

const MODE_NAMES: ReadonlyMap<string, string> = new Map([
	[ORANGE_MODE, "Orange"],
	...GAME_MODES.map((mode): [string, string] => [mode.id, mode.name]),
]);

/** The id of the title a mode counts for, or null when it has none. */
export function maniacIdOfMode(mode: string): string | null {
	const other = MODE_TITLES[mode];
	if (other !== undefined) {
		return other;
	}
	return MODE_NAMES.has(mode) ? mode : null;
}

/** Whether the servers may send `mode` as the mode of active time. */
export const isActiveMode = (mode: string): boolean => MODE_NAMES.has(mode);

/** Whether `name` is one of the nine classes. */
export const isActiveClass = (name: string): boolean =>
	Object.hasOwn(CLASS_NAMES, name);

const modeIds = [
	...new Set([...MODE_NAMES.keys()].flatMap((m) => maniacIdOfMode(m) ?? [])),
];

/** Every Maniac title: overall, then the modes, then the classes. */
export const MANIAC_TITLES: readonly ManiacTitle[] = [
	maniac("overall", OVERALL_MANIAC_ID, "Titan"),
	...modeIds.map((id) =>
		maniac("mode", id, TITLE_NAMES[id] ?? MODE_NAMES.get(id) ?? id)
	),
	...Object.entries(CLASS_NAMES).map(([id, name]) => maniac("class", id, name)),
];

const BY_ID: ReadonlyMap<string, ManiacTitle> = new Map(
	MANIAC_TITLES.map((title) => [title.id, title])
);

export const maniacTitle = (id: string): ManiacTitle | null =>
	BY_ID.get(id) ?? null;

/** The Maniac title with this title key, or null for any other key. */
export const maniacTitleOfKey = (key: string): ManiacTitle | null =>
	key.startsWith(MANIAC_TITLE_PREFIX)
		? maniacTitle(key.slice(MANIAC_TITLE_PREFIX.length))
		: null;

/** What the title asks for: "in MvM", "as Scout", "on Titan's servers". */
export function maniacWhere(title: ManiacTitle): string {
	const name = title.name.slice(0, -" Maniac".length);
	if (title.kind === "overall") {
		return "on Titan's servers";
	}
	return title.kind === "class" ? `as ${name}` : `in ${name}`;
}
