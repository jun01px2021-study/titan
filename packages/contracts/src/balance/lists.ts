// Balance Workshop (#1706): the weapon lists and the subtitles of the servers
// that players and staff change on the website. A list starts as the config
// file in the repo (./base/<list>.json); a version holds the weapons that
// differ from it, and the newest version is what the servers load at their
// next map change.

/** The first one is the list the website opens with. */
export const BALANCE_LIST_IDS = [
	"x1000-pvp",
	"x1000",
	"x1000-mvm",
	"x10",
	"ff2",
	"ma-bans",
	"ma-subtitles",
] as const;
export type BalanceListId = (typeof BALANCE_LIST_IDS)[number];

export const isBalanceList = (id: unknown): id is BalanceListId =>
	(BALANCE_LIST_IDS as readonly unknown[]).includes(id);

export const BALANCE_LISTS: Record<
	BalanceListId,
	{
		/** It says which weapons nobody can use, not what they do. */
		bans?: true;
		label: string;
		/** What its weapons do not count for. */
		note?: string;
		/** The list on top of this one in a mode: its weapons do not use this one. */
		over?: BalanceListId;
		/** Its entries are lines of text, not weapons. */
		text?: true;
		/** "a weapon of the …" */
		where: string;
	}
> = {
	ff2: { label: "Freak Fortress", where: "Freak Fortress maps" },
	"ma-bans": {
		bans: true,
		label: "Machine Attacks",
		where: "Machine Attacks maps",
	},
	"ma-subtitles": {
		label: "Machine Attacks",
		text: true,
		where: "Machine Attacks maps",
	},
	x10: {
		label: "x10",
		note: "It counts for weapons that are not in the Freak Fortress list.",
		over: "ff2",
		where: "Freak Fortress maps",
	},
	x1000: {
		label: "x1000 base",
		note: "On x1000 and x1000 MvM servers it counts for weapons that are not in their own list.",
		over: "x1000-mvm",
		where: "x1000 Deathrun maps",
	},
	"x1000-mvm": { label: "x1000 MvM", where: "x1000 MvM servers" },
	"x1000-pvp": {
		label: "x1000",
		note: "The Frying Pan, Ham Shank and other melee weapons that every class can use have the damage and speed of the Shovel, and you take no fall damage while you hold one.",
		where: "x1000 servers",
	},
};

export const isBanList = (list: BalanceListId): boolean =>
	BALANCE_LISTS[list].bans === true;

/** Whether its entries are lines of text: one attribute each, `LINE_TEXT`. */
export const isTextList = (list: BalanceListId): boolean =>
	BALANCE_LISTS[list].text === true;

/** What one entry of the list is called. */
export const listItem = (list: BalanceListId): "subtitle" | "weapon" =>
	isTextList(list) ? "subtitle" : "weapon";

/** An entry inside a sentence: "the Huntsman", "Episode 10b, line 3" */
export const listItemName = (list: BalanceListId, name: string): string =>
	isTextList(list) ? name : `the ${name}`;

/** "x1000 weapons", "Machine Attacks weapon bans", "Machine Attacks subtitles" */
export function listTitle(list: BalanceListId): string {
	const { bans, label, text } = BALANCE_LISTS[list];
	if (text) {
		return `${label} subtitles`;
	}
	return `${label} ${bans ? "weapon bans" : "weapons"}`;
}

/**
 * One attribute of a weapon; the value is the number as the game reads it.
 * A subtitle has one, `LINE_TEXT`, and its value is the text.
 */
export interface BalanceAttribute {
	name: string;
	value: string;
}

/** What a banned weapon has in a ban list; the others there have nothing. */
export const BAN: BalanceAttribute = { name: "banned", value: "1" };

export const isBanned = (attributes: readonly BalanceAttribute[]): boolean =>
	attributes.some(({ name }) => name === BAN.name);

/** The weapon the other way round: banned, or allowed again. */
export const flipBan = (
	attributes: readonly BalanceAttribute[]
): BalanceAttribute[] => (isBanned(attributes) ? [] : [BAN]);

/** The one attribute of a subtitle. */
export const LINE_TEXT = "text";

/** The text of a subtitle, with its line breaks. */
export const lineText = (attributes: readonly BalanceAttribute[]): string =>
	attributes.find(({ name }) => name === LINE_TEXT)?.value ?? "";

/** "10b/t_1_1_97941": the episode, then the line's name in the map. */
export const isLineId = (id: string): boolean => id.includes("/");

/** A weapon of a list, or a line. Skins and Botkillers with the same stats are one. */
export interface BalanceWeapon {
	attributes: BalanceAttribute[];
	/** The first of its keys; of a line, see `isLineId`. */
	id: string;
	/**
	 * Item ids and weapon classes the game looks it up by. Of a line: the map
	 * and the line's name in it, "mvm_ma_ep10b_3_v3/t_1_1_97941".
	 */
	keys: string[];
	name: string;
}

/** A weapon that differs from the file: all its attributes, not only the new. */
export interface BalanceChange {
	attributes: BalanceAttribute[];
	id: string;
	/** Why it is banned, as players read it in game. Only in a ban list. */
	reason?: string;
}

/** The game reads the value into eight characters. */
export const BALANCE_VALUE_MAX = 7;
/** Bytes of a subtitle: more do not fit one message on the screen. */
export const BALANCE_TEXT_MAX = 220;
export const BALANCE_TEXT_BREAKS_MAX = 7;
export const BALANCE_ATTRIBUTES_MAX = 16;
export const BALANCE_NOTE_MAX = 300;
/** Versions on one page of the history. */
export const BALANCE_VERSIONS_PAGE = 20;

export type BalanceVersionSource = "edit" | "rollback" | "vote";

/** One saved version of a list, as staff see it. */
export interface BalanceVersion {
	/** Who saved it; null when the account is gone. */
	by: { id: string; name: string } | null;
	createdAt: string;
	/** The weapons this version changed, compared with the one before. */
	diffs: BalanceDiff[];
	/** Whether the servers load this one. */
	live: boolean;
	note: string;
	number: number;
	/** The version a roll back went to. */
	restored: number | null;
	source: BalanceVersionSource;
}

/** One weapon before and after. */
export interface BalanceDiff {
	after: BalanceAttribute[];
	before: BalanceAttribute[];
	id: string;
	name: string;
}

/** A server that loads the list, and the version it runs. */
export interface BalanceServer {
	hostname: string;
	id: string;
	loadedAt: string;
	version: number;
}

/** `GET /api/servers/admin/balance/:list` */
export interface BalanceListDetail {
	/** Weapons that differ from the file. */
	changes: BalanceChange[];
	servers: BalanceServer[];
	/** 0 is the file. */
	version: number;
}

/** `GET /api/servers/admin/balance/:list/versions` */
export interface BalanceVersionPage {
	items: BalanceVersion[];
	/** Send it as `before` for older versions; null on the last page. */
	next: number | null;
}
