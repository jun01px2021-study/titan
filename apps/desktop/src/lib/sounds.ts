// Downloads, Hit and kill sounds (#844): GameBanana's TF2 hit sounds and kill
// sounds (src-tauri/src/content/mods/gamebanana/sounds). What the launcher
// asks for and the words about what TF2 plays (pure, unit tested).
import { type GameSetting, type GameSettings, WORDS } from "./game-settings";
import { isSearch, type ModSort } from "./gamebanana";
import { matchesSearch } from "./pack-sections";

export type SoundKind = "hit" | "kill";
export const KINDS: readonly SoundKind[] = ["hit", "kill"];

/**
 * Not `updated`: GameBanana then leaves out every sound that never had an
 * update, which is most of them.
 */
export type SoundSort = Exclude<ModSort, "updated">;

/** A sound in a list. `added` is in Unix seconds. */
export interface SoundCard {
	added: number;
	author: string;
	id: number;
	likes: number;
	name: string;
	/** GameBanana's own recording of it. */
	preview: string | null;
	url: string;
	views: number;
}

export interface SoundList {
	more: boolean;
	page: number;
	sounds: SoundCard[];
}

/** The sound in Titan's own folder. */
export interface PlacedSound {
	author: string;
	/** Which file of the download it is. */
	fileName: string;
	id: number;
	installedAt: number;
	licence: string;
	name: string;
	url: string;
}

export interface SoundOption {
	/** Where in the download it was; may be empty. */
	folder: string;
	id: string;
	name: string;
	seconds: number;
}

/** Asked instead of installing right away. */
export interface SoundQuestion {
	id: number;
	kind: "choose";
	options: SoundOption[];
	/** How many more TF2 can't play. */
	unusable: number;
}

/** Something in `tf/custom` that brings the sound. */
export interface SoundEntry {
	label: string;
	mine: boolean;
	name: string;
}

export interface SoundStatus {
	/** As TF2 looks through them: it plays the first one, else its own. */
	entries: SoundEntry[];
	kind: SoundKind;
	mine: PlacedSound | null;
	/** Titan's sound is turned off on the Installations page. */
	off: boolean;
}

export interface SoundsArgs {
	kind: SoundKind;
	page: number;
	query?: string;
	sort: SoundSort;
}

/** Part of `Commands` in types.ts. */
export interface SoundCommands {
	/** Drops a download whose question was closed. */
	gamebanana_sound_discard: { args: { kind: SoundKind }; result: null };
	gamebanana_sound_remove: { args: { kind: SoundKind }; result: null };
	/** A `data:` address of a file to pick, or of the sound in use. */
	gamebanana_sound_sample: {
		args: { kind: SoundKind; pick?: string };
		result: string;
	};
	gamebanana_sound_use: {
		args: { id: number; kind: SoundKind; pick?: string };
		result: SoundQuestion | (PlacedSound & { kind: "installed" });
	};
	gamebanana_sounds: { args: SoundsArgs; result: SoundList };
	gamebanana_sounds_in_use: { args: undefined; result: SoundStatus[] };
}

/** The page's place: `#downloads/sounds`. */
export const SOUNDS_ITEM = "sounds";

/** What the entry in Downloads says, and what its search finds it by. */
export const SOUNDS = {
	description:
		"Listen to thousands of sounds from GameBanana and use one with a click.",
	meta: "From GameBanana",
	name: "Hit and kill sounds",
};

export const matchesSounds = (query: string): boolean =>
	matchesSearch(
		{
			description: `${SOUNDS.description} hitsounds killsounds`,
			name: SOUNDS.name,
		},
		query
	);

/** Its folder in `tf/custom`, and the key of its progress. */
export const SOUND_KEY: Record<SoundKind, string> = {
	hit: "0-titan-hitsound",
	kill: "0-titan-killsound",
};

/** The file TF2 looks for. */
const FILE: Record<SoundKind, string> = {
	hit: "hitsound.wav",
	kill: "killsound.wav",
};

export const NOUN: Record<SoundKind, string> = {
	hit: "hit sound",
	kill: "kill sound",
};

export const TITLE: Record<SoundKind, string> = {
	hit: "Hit sound",
	kill: "Kill sound",
};

export const SORTS: { label: string; value: SoundSort }[] = [
	{ label: "Most popular", value: "popular" },
	{ label: "Newest", value: "newest" },
	{ label: "Most liked", value: "liked" },
];

/** One letter is no search yet: the whole list stays. */
export const soundsArgs = (
	view: { kind: SoundKind; query: string; sort: SoundSort },
	page: number
): SoundsArgs => ({
	kind: view.kind,
	page,
	query: isSearch(view.query) ? view.query.trim() : undefined,
	sort: view.sort,
});

/** Every loaded page as one list; one that moved a page down is there once. */
export function soundsOf(pages: readonly SoundList[]): SoundCard[] {
	const sounds = new Map<number, SoundCard>();
	for (const sound of pages.flatMap((page) => page.sounds)) {
		if (!sounds.has(sound.id)) {
			sounds.set(sound.id, sound);
		}
	}
	return [...sounds.values()];
}

/** Ticked when the question opens: the one with TF2's own file name. */
export const firstPick = (kind: SoundKind, options: readonly SoundOption[]) =>
	(
		options.find((option) => option.name.toLowerCase() === FILE[kind]) ??
		options[0]
	)?.id ?? null;

export const optionNote = ({ folder, seconds }: SoundOption): string =>
	[
		seconds < 0.1 ? "Under 0.1 seconds" : `${seconds.toFixed(1)} seconds`,
		folder,
	]
		.filter(Boolean)
		.join(" · ");

export const unusableText = (count: number): string =>
	count === 1
		? "1 more sound in this download doesn't work in TF2."
		: `${count} more sounds in this download don't work in TF2.`;

/** "a", "a and b", "a, b and c". */
function listed(names: readonly string[]): string {
	const last = names.at(-1) ?? "";
	return names.length > 1
		? `${names.slice(0, -1).join(", ")} and ${last}`
		: last;
}

const ORDER = "TF2 uses the first folder in alphabetical order";

/** What else brings the sound and which one wins; null when nothing does. */
export function winnerText(status: SoundStatus): string | null {
	const { entries, kind, mine, off } = status;
	const [first, ...rest] = entries;
	const noun = NOUN[kind];
	const has = (names: readonly string[]) =>
		`${listed(names)} ${names.length === 1 ? "has" : "have"} a ${noun} too`;
	if (mine && off) {
		return `${mine.name} is turned off in Installations.`;
	}
	if (!first) {
		return null;
	}
	if (first.mine) {
		return rest.length > 0
			? `${has(rest.map(({ label }) => label))}. Yours wins: ${ORDER}.`
			: null;
	}
	if (mine) {
		return `${first.label} wins over ${mine.name}: ${ORDER}. Turn ${first.label} off in Installations to hear yours.`;
	}
	return rest.length > 0
		? `${has(rest.map(({ label }) => label))}. ${first.label} wins: ${ORDER}.`
		: "It came with something in TF2's custom folder.";
}

/** What TF2 plays once Titan's sound is gone. */
export function backText(status: SoundStatus | undefined, kind: SoundKind) {
	const other = status?.entries.find((entry) => !entry.mine);
	return other
		? `Your ${NOUN[kind]} is removed. TF2 now plays the one of ${other.label}.`
		: `TF2's own ${NOUN[kind]} is back.`;
}

/** The game settings that decide whether TF2 plays the file, by their ids. */
const SETTING: Record<SoundKind, { on: string; which: string }> = {
	hit: { on: "hitSound", which: "hitSoundKind" },
	kill: { on: "killSound", which: "killSoundKind" },
};
const ON = "on";
/** TF2's "Default" is the one that plays the file. */
const FROM_FILE = "default";

export interface SettingValue {
	id: string;
	value: string | null;
}

const both = (kind: SoundKind, { settings }: GameSettings) => {
	const find = (id: string) => settings.find((one) => one.id === id);
	const wanted: [GameSetting | undefined, string][] = [
		[find(SETTING[kind].on), ON],
		[find(SETTING[kind].which), FROM_FILE],
	];
	return wanted.flatMap(([setting, value]) =>
		setting ? [{ setting, value }] : []
	);
};

/** What has to change in TF2's settings before it plays the file. */
export const toTurnOn = (kind: SoundKind, settings: GameSettings) =>
	both(kind, settings)
		.filter(({ setting, value }) => setting.value !== value)
		.map(({ setting, value }) => ({
			id: setting.id,
			value,
			was: setting.value,
		}));

/**
 * What to put back after Titan's sound is gone: the settings it changed, but
 * not one the player picked again since. A null value is a reset.
 */
export const toPutBack = (
	kind: SoundKind,
	settings: GameSettings,
	remembered: Readonly<Record<string, string | null>>
): SettingValue[] =>
	both(kind, settings).flatMap(({ setting, value }) => {
		const was = remembered[setting.id];
		if (was === undefined || setting.value !== value) {
			return [];
		}
		return [{ id: setting.id, value: was === setting.before ? null : was }];
	});

/**
 * Why TF2 stays silent or plays another sound; null when all is well. `fix`
 * is the button that has the launcher change it.
 */
export function settingProblem(
	kind: SoundKind,
	settings: GameSettings
): { fix: string | null; text: string } | null {
	const wrong = toTurnOn(kind, settings);
	const [first] = wrong;
	if (!first) {
		// Set, but only the launcher's own file says so, and that one is left out.
		return settings.tooLong &&
			both(kind, settings).some(({ setting }) => setting.changed)
			? {
					fix: null,
					text: `Your launch options are too long to turn ${NOUN[kind]}s on with PLAY. Shorten them in Settings, or turn ${NOUN[kind]}s on in TF2's advanced options.`,
				}
			: null;
	}
	if (first.id === SETTING[kind].on) {
		return {
			fix: "Turn on",
			text: `${TITLE[kind]}s are turned off in TF2's settings.`,
		};
	}
	const other = first.was && WORDS[first.id]?.options?.[first.was];
	return {
		fix: "Use this one",
		text: other
			? `TF2's settings pick its ${other} sound instead.`
			: "TF2's settings pick another sound instead.",
	};
}

/** The toast after a sound went in. */
export function usedText(
	{ kind, name }: { kind: SoundKind; name: string },
	turnedOn: boolean
): string {
	const now = `${name} is your ${NOUN[kind]} now.`;
	return turnedOn
		? `${now} It is turned on in TF2's settings too, from the next PLAY.`
		: now;
}
