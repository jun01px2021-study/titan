// What a player can filter the feed by (#1707): every kind of post in a few
// groups, the smallest rarity of an item post, and whose posts. One list for
// the server and the site. A new post kind needs a place in FEED_GROUPS
// (apps/server/src/services/social/feed-kinds.test.ts fails without one).
//
// No imports: the first load of the site reads this file (zod-free.test.ts).
// The zod checks are in ./feed-filter-schema.

/** The groups of the filter menu, in order. A group's id is never a kind. */
export const FEED_GROUPS = [
	{
		id: "posts",
		kinds: [
			{ kind: "user", label: "Posts" },
			{ kind: "thread_new", label: "Forum Threads" },
			{ kind: "loadout_shared", label: "Shared Loadouts" },
			{ kind: "screenshot_shared", label: "Screenshots" },
		],
		label: "Player Posts",
	},
	{
		id: "items",
		kinds: [
			{ kind: "rare_drop", label: "Rare Finds" },
			{ kind: "unusual_drop", label: "Unusual Finds" },
			{ kind: "weapon_kept", label: "Kept Weapons" },
			{ kind: "flair_unlocked", label: "Flair Unlocked" },
			{ kind: "big_purchase", label: "Large Purchases" },
			{ kind: "trade_posted", label: "New Trades" },
			{ kind: "trade_sold", label: "Completed Trades" },
			{ kind: "reputation", label: "Trade Reputation" },
			{ kind: "item_crafted", label: "Crafted Items" },
			{ kind: "card_set_done", label: "Card Sets" },
			{ kind: "bounty_head", label: "Bounty Heads" },
		],
		label: "Drops and Items",
	},
	{
		id: "progress",
		kinds: [
			{ kind: "level_up", label: "Level Milestones" },
			{ kind: "rebirth", label: "Rebirths" },
			{ kind: "achievement", label: "Achievements" },
			{ kind: "title_won", label: "Titles Won" },
			{ kind: "medal_earned", label: "Medals" },
			{ kind: "battlepass_done", label: "Finished Battle Passes" },
			{ kind: "contract_done", label: "Class Contracts" },
			{ kind: "pack_done", label: "Challenge Packs" },
			{ kind: "mission_done", label: "Finished Missions" },
			{ kind: "playtime", label: "Playtime Milestones" },
			{ kind: "climb_best", label: "Climb Records" },
			{ kind: "collection_done", label: "Collection Sections" },
			{ kind: "season_place", label: "Season Winners" },
			{ kind: "season_top", label: "Season Results" },
			{ kind: "tournament_top", label: "Tournament Results" },
			{ kind: "legend_defeated", label: "Defeated Legends" },
		],
		label: "Progress",
	},
	{
		id: "guilds",
		kinds: [
			{ kind: "guild_founded", label: "New Guilds" },
			{ kind: "guild_joined", label: "New Members" },
			{ kind: "guild_owner", label: "New Owners" },
			{ kind: "guild_renamed", label: "New Names" },
			{ kind: "guild_contract", label: "Guild Contracts" },
		],
		label: "Guilds",
	},
	{
		id: "casino",
		kinds: [
			{ kind: "coinflip_win", label: "Big Coinflip Wins" },
			{ kind: "jackpot_win", label: "Big Jackpot Wins" },
			{ kind: "safe_new", label: "New Safes" },
			{ kind: "safe_status", label: "Safe Pots" },
			{ kind: "safe_unlocked", label: "Cracked Safes" },
			{ kind: "safe_exploded", label: "Exploded Safes" },
			{ kind: "lottery_status", label: "Lottery Pots" },
			{ kind: "lottery_contribution", label: "Lottery Additions" },
			{ kind: "lottery_winner", label: "Lottery Winners" },
		],
		label: "Casino",
	},
	{
		id: "events",
		kinds: [
			{ kind: "daily_raid", label: "Daily Raids" },
			{ kind: "community_challenge_started", label: "New Community Goals" },
			{
				kind: "community_challenge_completed",
				label: "Reached Community Goals",
			},
			{
				kind: "community_challenge_overtime",
				label: "Community Goals In Overtime",
			},
			{ kind: "giveaway", label: "Giveaways" },
			{ kind: "mystery_box", label: "Bundles" },
			{ kind: "secret_santa", label: "Secret Santa" },
			{ kind: "community_place", label: "Community Goal Winners" },
			{ kind: "advent_done", label: "Finished Advent Calendars" },
			{ kind: "santa_opened", label: "Secret Santa Gifts" },
		],
		label: "Events and Challenges",
	},
	{
		id: "together",
		kinds: [
			{ kind: "marriage", label: "Weddings" },
			{ kind: "anniversary", label: "Wedding Anniversaries" },
			{ kind: "birthday", label: "Birthdays" },
			{ kind: "lfg", label: "Parties" },
		],
		label: "Marriages and Parties",
	},
	{
		id: "updates",
		kinds: [
			{ kind: "blog", label: "Blog Posts" },
			{ kind: "patch", label: "Patch Notes" },
			{ kind: "news", label: "News" },
			{ kind: "workshop_accepted", label: "Accepted Workshop Items" },
			{ kind: "vote_accepted", label: "Accepted Votes" },
			{ kind: "plus_donation", label: "Titan+" },
		],
		label: "Updates and News",
	},
] as const;

export type FeedGroup = (typeof FEED_GROUPS)[number];
export type FeedGroupId = FeedGroup["id"];
export type FilterKind = FeedGroup["kinds"][number]["kind"];

const entries: readonly { kind: FilterKind; label: string }[] =
	FEED_GROUPS.flatMap(({ kinds }) => [...kinds]);

/** Every kind with a switch, in the order of the menu. */
export const FILTER_KINDS: readonly FilterKind[] = entries.map(
	({ kind }) => kind
);

const LABELS: ReadonlyMap<string, string> = new Map(
	entries.map(({ kind, label }) => [kind, label])
);

export const isFilterKind = (kind: string): kind is FilterKind =>
	LABELS.has(kind);

/** The name of a kind; null for a kind without a switch. */
export const feedKindLabel = (kind: string): string | null =>
	LABELS.get(kind) ?? null;

/** Whose posts. */
export const FEED_FROM = ["everyone", "following", "guild"] as const;
export type FeedFrom = (typeof FEED_FROM)[number];
export const FEED_FROM_LABEL: Readonly<Record<FeedFrom, string>> = {
	everyone: "Everyone",
	following: "Following",
	guild: "My Guild",
};

/**
 * The rarities of items above Common, lowest first, as an address has them:
 * ITEM_QUALITIES of ./items in lower case (feed-kinds.test.ts compares them).
 */
export const FEED_RARITIES = [
	"uncommon",
	"rare",
	"epic",
	"legendary",
	"mythic",
	"holy",
	"divine",
	"grand",
	"sacred",
	"exotic",
	"corrupted",
	"lost",
	"iconic",
	"titanium",
] as const;
export type FeedRarity = (typeof FEED_RARITIES)[number];

/** "epic" as the items have it: "Epic". */
export const rarityLabel = (rarity: FeedRarity): string =>
	rarity.charAt(0).toUpperCase() + rarity.slice(1);

/** The kinds whose posts name the rarity of their items. */
export const RARITY_KINDS: readonly FilterKind[] = [
	"rare_drop",
	"unusual_drop",
	"weapon_kept",
];

/**
 * What a player filters the feed by. It keeps the kinds that are switched
 * off, so a kind added later shows for everyone.
 */
export interface FeedChoice {
	from: FeedFrom;
	off: readonly FilterKind[];
	/** Item posts of this rarity or better; null: any. */
	rarity: FeedRarity | null;
}

export const NO_FILTER: FeedChoice = {
	from: "everyone",
	off: [],
	rarity: null,
};

/** The same choice in one form: known kinds alone, once, in menu order. */
export function cleanFeedChoice(choice: {
	from?: string | null;
	off?: readonly string[] | null;
	rarity?: string | null;
}): FeedChoice {
	const off = new Set(choice.off);
	return {
		from: FEED_FROM.find((from) => from === choice.from) ?? "everyone",
		off: FILTER_KINDS.filter((kind) => off.has(kind)),
		rarity: FEED_RARITIES.find((rarity) => rarity === choice.rarity) ?? null,
	};
}

/** How a choice stands in an address and in a feed request. */
export interface FeedChoiceQuery {
	from?: string | null;
	/** Group ids and kinds switched off, with commas. */
	hide?: string | null;
	rarity?: string | null;
	/** Group ids and kinds switched on, with commas: all others are off. */
	show?: string | null;
}

export const FEED_CHOICE_PARAMS = ["from", "hide", "rarity", "show"] as const;

/** The kinds that a list of group ids and kinds names. */
function kindsNamed(list: string | null | undefined): Set<string> {
	const names = new Set((list ?? "").split(","));
	return new Set(
		FEED_GROUPS.flatMap(({ id, kinds }) =>
			kinds
				.map(({ kind }) => kind)
				.filter((kind) => names.has(id) || names.has(kind))
		)
	);
}

/**
 * A choice from an address. What it does not know is left out: a link of a
 * later version still opens, and a list that names nothing known hides
 * nothing.
 */
export function parseFeedChoice(query: FeedChoiceQuery): FeedChoice {
	const shown = kindsNamed(query.show);
	const hidden = kindsNamed(query.hide);
	return cleanFeedChoice({
		from: query.from,
		off: FILTER_KINDS.filter(
			(kind) => hidden.has(kind) || (shown.size > 0 && !shown.has(kind))
		),
		rarity: query.rarity,
	});
}

/** The shortest list of group ids and kinds that names exactly `kinds`. */
function nameKinds(kinds: ReadonlySet<string>): string[] {
	return FEED_GROUPS.flatMap((group) => {
		const named = group.kinds
			.map(({ kind }) => kind)
			.filter((k) => kinds.has(k));
		return named.length === group.kinds.length ? [group.id] : named;
	});
}

/** A choice for an address; an empty object when nothing is filtered. */
export function feedChoiceQuery(choice: FeedChoice): Record<string, string> {
	const { from, off, rarity } = cleanFeedChoice(choice);
	const hidden = new Set<string>(off);
	const hide = nameKinds(hidden);
	const show = nameKinds(
		new Set(FILTER_KINDS.filter((kind) => !hidden.has(kind)))
	);
	const kinds: Record<string, string> =
		show.length > 0 && show.length < hide.length
			? { show: show.join(",") }
			: { hide: hide.join(",") };
	return {
		...(from === "everyone" ? {} : { from }),
		...(off.length > 0 ? kinds : {}),
		...(rarity ? { rarity } : {}),
	};
}

/** One text per choice, for cache keys; "" when nothing is filtered. */
export const feedChoiceKey = (choice: FeedChoice): string =>
	new URLSearchParams(feedChoiceQuery(choice)).toString();

/** The choice that `feedChoiceKey` wrote. */
export function feedChoiceOfKey(key: string): FeedChoice {
	const params = new URLSearchParams(key);
	return parseFeedChoice({
		from: params.get("from"),
		hide: params.get("hide"),
		rarity: params.get("rarity"),
		show: params.get("show"),
	});
}

/** The rarity still has posts to work on. */
const rarityCounts = ({ off, rarity }: FeedChoice): boolean =>
	rarity !== null && RARITY_KINDS.some((kind) => !off.includes(kind));

/** The name of a group or a kind. */
const nameLabel = (name: string): string =>
	FEED_GROUPS.find(({ id }) => id === name)?.label ?? LABELS.get(name) ?? name;

/** "Only News" when one group or kind is left, else what is off. */
function kindLines(off: readonly FilterKind[]): string[] {
	const hidden = new Set<string>(off);
	const [first, ...others] = nameKinds(
		new Set(FILTER_KINDS.filter((kind) => !hidden.has(kind)))
	);
	return first && others.length === 0
		? [`Only ${nameLabel(first)}`]
		: nameKinds(hidden).map((name) => `No ${nameLabel(name)}`);
}

/**
 * What is filtered, a line for each: "Following", "No Casino", "No Weddings",
 * "Epic or better". A whole group is one line, and so is the only one left.
 */
export function feedChoiceLines(choice: FeedChoice): string[] {
	const { from, off, rarity } = choice;
	return [
		...(from === "everyone" ? [] : [FEED_FROM_LABEL[from]]),
		...kindLines(off),
		...(rarity && rarityCounts(choice)
			? [`${rarityLabel(rarity)} or better`]
			: []),
	];
}

/** The number on the filter button. */
export const feedChoiceCount = (choice: FeedChoice): number =>
	feedChoiceLines(choice).length;

/** `kinds` switched on or off. */
export function switchKinds(
	choice: FeedChoice,
	kinds: readonly string[],
	on: boolean
): FeedChoice {
	const others = choice.off.filter((kind) => !kinds.includes(kind));
	return cleanFeedChoice({
		...choice,
		off: on ? others : [...others, ...kinds],
	});
}
