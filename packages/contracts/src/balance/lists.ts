// Balance Workshop (#1706): the weapon lists of the servers that players and
// staff change on the website. A list starts as the config file in the repo
// (./base/<list>.json); a version holds the weapons that differ from it, and
// the newest version is what the servers load at their next map change.

export const BALANCE_LIST_IDS = ["x1000"] as const;
export type BalanceListId = (typeof BALANCE_LIST_IDS)[number];

export const BALANCE_LISTS: Record<
	BalanceListId,
	{ label: string; where: string }
> = {
	x1000: { label: "x1000", where: "x1000 servers" },
};

/** One attribute of a weapon; the value is the number as the game reads it. */
export interface BalanceAttribute {
	name: string;
	value: string;
}

/** A weapon of a list. Skins and Botkillers with the same stats are one. */
export interface BalanceWeapon {
	attributes: BalanceAttribute[];
	/** The first of its keys. */
	id: string;
	/** Item ids and weapon classes the game looks it up by. */
	keys: string[];
	name: string;
}

/** A weapon that differs from the file: all its attributes, not only the new. */
export interface BalanceChange {
	attributes: BalanceAttribute[];
	id: string;
}

/** The game reads the value into eight characters. */
export const BALANCE_VALUE_MAX = 7;
export const BALANCE_ATTRIBUTES_MAX = 15;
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
