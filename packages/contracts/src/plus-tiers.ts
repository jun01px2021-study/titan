// The Titan+ loyalty ladder: the longer someone has had Titan+, the higher
// their crest. One list for the server (which tier a profile shows,
// apps/server/src/services/commerce/plus-profile-tier.ts) and the site (the
// ladder on the Plus page and the crest). Zod-free: client components import it.
//
// A month is a Titan+ month (31 days) that was really used; the server counts
// them (apps/server/src/services/commerce/plus-loyalty.ts).

export type PlusTierId =
	| "steel"
	| "bronze"
	| "silver"
	| "gold"
	| "platinum"
	| "ruby"
	| "obsidian"
	| "titan";

export interface PlusTier {
	id: PlusTierId;
	/** 1-based, for "Tier 4 of 8". */
	index: number;
	/** Months with Titan+ needed to reach it. */
	months: number;
	name: string;
}

export const PLUS_TIERS: readonly PlusTier[] = [
	{
		id: "steel",
		index: 1,
		months: 1,
		name: "Steel",
	},
	{
		id: "bronze",
		index: 2,
		months: 3,
		name: "Bronze",
	},
	{
		id: "silver",
		index: 3,
		months: 6,
		name: "Silver",
	},
	{
		id: "gold",
		index: 4,
		months: 12,
		name: "Gold",
	},
	{
		id: "platinum",
		index: 5,
		months: 24,
		name: "Platinum",
	},
	{
		id: "ruby",
		index: 6,
		months: 36,
		name: "Ruby",
	},
	{
		id: "obsidian",
		index: 7,
		months: 48,
		name: "Obsidian",
	},
	{
		id: "titan",
		index: 8,
		months: 60,
		name: "Titan",
	},
];

export const tierById = (id: PlusTierId): PlusTier =>
	PLUS_TIERS.find((t) => t.id === id) ?? (PLUS_TIERS[0] as PlusTier);

/** Highest tier reached, or null before the first month is done. */
export function plusTierFor(months: number): PlusTier | null {
	let reached: PlusTier | null = null;
	for (const tier of PLUS_TIERS) {
		if (months >= tier.months) {
			reached = tier;
		}
	}
	return reached;
}
