// Strange items (#316, #1358): a copy that counts its owner's kills while it is
// equipped, with TF2's rank names. The count is stored on the copy
// (`InventoryItem.strange`); how a copy becomes Strange and which types can be
// is in ./strange-tools.ts.
//
// No zod and no other imports here: client components read this file.

/** What a Strange copy shows: its kills so far. */
export interface StrangeView {
	kills: number;
}

export interface StrangeRank {
	/** Kills from which a copy has this rank. */
	from: number;
	name: string;
}

/** TF2's kill ranks (KillEaterRank), lowest first. */
export const STRANGE_RANKS: readonly StrangeRank[] = [
	{ from: 0, name: "Strange" },
	{ from: 10, name: "Unremarkable" },
	{ from: 25, name: "Scarcely Lethal" },
	{ from: 45, name: "Mildly Menacing" },
	{ from: 70, name: "Somewhat Threatening" },
	{ from: 100, name: "Uncharitable" },
	{ from: 135, name: "Notably Dangerous" },
	{ from: 175, name: "Sufficiently Lethal" },
	{ from: 225, name: "Truly Feared" },
	{ from: 275, name: "Spectacularly Lethal" },
	{ from: 350, name: "Gore-Spattered" },
	{ from: 500, name: "Wicked Nasty" },
	{ from: 750, name: "Positively Inhumane" },
	{ from: 999, name: "Totally Ordinary" },
	{ from: 1000, name: "Face-Melting" },
	{ from: 1500, name: "Rage-Inducing" },
	{ from: 2500, name: "Server-Clearing" },
	{ from: 5000, name: "Epic" },
	{ from: 7500, name: "Legendary" },
	{ from: 7616, name: "Australian" },
	{ from: 8500, name: "Hale's Own" },
];

/** The rank name of a count: "Face-Melting". */
export const strangeRank = (kills: number): string =>
	STRANGE_RANKS.findLast((rank) => kills >= rank.from)?.name ?? "Strange";

/** The rank after this count, or null at the last one. */
export const nextStrangeRank = (kills: number): StrangeRank | null =>
	STRANGE_RANKS.find((rank) => rank.from > kills) ?? null;

/** "1,234", written the same on the server, the site and in game. */
export const strangeKills = (kills: number): string =>
	kills.toLocaleString("en-US");

/** The line of a Strange copy: "Face-Melting, Kills: 1,234". */
export const strangeLine = ({ kills }: StrangeView): string =>
	`${strangeRank(kills)}, Kills: ${strangeKills(kills)}`;

/**
 * What goes before the name of a Strange copy, with its space, as in TF2:
 * "Face-Melting ". Empty for every other copy, and for one its owner named
 * (#1358), which shows only that name.
 */
export const strangePrefix = (
	strange: StrangeView | null | undefined,
	customName?: string | null
): string => (strange && !customName ? `${strangeRank(strange.kills)} ` : "");
