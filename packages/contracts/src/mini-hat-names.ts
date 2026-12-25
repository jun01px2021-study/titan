// The names of the mini hats (#1998), apart from ./mini-hats: the staff editor
// and the check of an item's function need no game files and no sizes.
//
// Pure data and functions: web, native and the server import this file.

/** Slug to name: the hat's name in TF2. Each has a row in ./mini-hats. */
export const MINI_HAT_NAMES = {
	dueler: "Dueler",
	gifting_man: "Gifting Man From Gifting Land",
	philateler: "Philateler",
	bounty_hat: "Bounty Hat",
	treasure_hat: "Treasure Hat",
	point_and_shoot: "Point and Shoot",
	headsplitter: "Horrific Headsplitter",
	killer_exclusive: "Killer Exclusive",
	munitionne: "Gentle Munitionne of Leisure",
	voodoo_juju: "Voodoo Juju",
	wiki_cap: "Wiki Cap",
	crones_dome: "Crone's Dome",
	world_traveler: "World Traveler's Hat",
	antlers: "Antlers",
	bmoc: "B.M.O.C.",
	head_of_steam: "Full Head of Steam",
	undeniable_wealth: "Hat of Undeniable Wealth and Respect",
	conspiracy_cap: "Conspiracy Cap",
	ebenezer: "Ebenezer",
	slight_return: "Voodoo JuJu (Slight Return)",
	lofi_longwave: "Lo-Fi Longwave",
	summer_hat: "Summer Hat",
	proof_of_purchase: "Proof of Purchase",
	engineers_cap: "Engineer's Cap",
	aperture_hard_hat: "Aperture Labs Hard Hat",
	towering_pillar: "Towering Pillar of Hats",
	noble_amassment: "Noble Amassment of Hats",
	modest_pile: "Modest Pile of Hat",
	tin_1000: "Tin-1000",
	steel_toe: "Stately Steel Toe",
	bloodhound: "Bloodhound",
	slope_scopers: "Soldier's Slope Scopers",
	max_head: "Max's Severed Head",
	cheaters_lament: "Cheater's Lament",
	ghostly_gibus: "Ghostly Gibus",
} as const satisfies Record<string, string>;

export type MiniHatSlug = keyof typeof MINI_HAT_NAMES;

/** One of the slugs and nothing else: the game shows no other model. */
export const MINI_HAT_FUNCTION_FORMAT = new RegExp(
	`^(?:${Object.keys(MINI_HAT_NAMES).join("|")})$`
);
