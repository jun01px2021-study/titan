// Balance Workshop (#1706): the weapon lists of the servers that players and
// staff change on the website. A list starts as the config file in the repo
// (./base/<list>.json); a version holds the weapons that differ from it, and
// the newest version is what the servers load at their next map change.

export const BALANCE_LIST_IDS = [
	"x1000",
	"x1000-mvm",
	"x10",
	"ff2",
	"ma-bans",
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
	x10: {
		label: "x10",
		note: "It counts for weapons that are not in the Freak Fortress list.",
		over: "ff2",
		where: "Freak Fortress maps",
	},
	x1000: {
		label: "x1000",
		note: "On MvM servers it counts for weapons that are not in the x1000 MvM list.",
		over: "x1000-mvm",
		where: "x1000 servers",
	},
	"x1000-mvm": { label: "x1000 MvM", where: "x1000 MvM servers" },
};

export const isBanList = (list: BalanceListId): boolean =>
	BALANCE_LISTS[list].bans === true;

/** "x1000 weapons", "Machine Attacks weapon bans" */
export const listTitle = (list: BalanceListId): string =>
	`${BALANCE_LISTS[list].label} ${isBanList(list) ? "weapon bans" : "weapons"}`;

/** One attribute of a weapon; the value is the number as the game reads it. */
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
	/** Why it is banned, as players read it in game. Only in a ban list. */
	reason?: string;
}

/** The game reads the value into eight characters. */
export const BALANCE_VALUE_MAX = 7;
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
