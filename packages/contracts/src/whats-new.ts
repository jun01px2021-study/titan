// What is new since a player last looked, per part of the site (#1559): one
// request answers every section, one "last seen" time per section is kept on
// the account. titan.tf and the launcher draw the same counters from it.

/** The parts of the site that count what is new. */
export const NEWS_SECTIONS = [
	"daily",
	"campaign",
	"contract-market",
	"shop",
	"supply",
	"tickets",
	"offers",
	"answers",
	"bought",
	"sold",
	"outpost",
	"battlepass",
	"arcade",
	"lottery",
	"giveaways",
	"events",
	"advent",
	"santa",
	"dailies",
	"guilds",
	"guild-contracts",
	"guild-posts",
	"messages",
	"orders",
	"workshop",
	"votes",
	"weapon-votes",
	"updates",
	"withdrawals",
] as const;
export type NewsSection = (typeof NEWS_SECTIONS)[number];

export const NEWS_PATH = "/api/me/news";

/** The page of each section: the sidebar entry that carries its counter. */
export const NEWS_HREF: Record<NewsSection, string> = {
	advent: "/advent",
	answers: "/trading",
	arcade: "/arcade",
	battlepass: "/battlepass",
	bought: "/market/orders",
	campaign: "/contracts/campaign",
	"contract-market": "/contracts/market",
	dailies: "/dailies",
	daily: "/contracts/daily",
	events: "/events",
	giveaways: "/arcade/giveaways",
	"guild-contracts": "/guilds",
	"guild-posts": "/guilds",
	guilds: "/guilds",
	lottery: "/arcade/lottery",
	messages: "/messages",
	offers: "/trading",
	orders: "/market/orders",
	outpost: "/outpost",
	santa: "/secret-santa",
	shop: "/shop",
	sold: "/market/orders",
	supply: "/supply",
	tickets: "/inventory/tickets",
	updates: "/updates",
	votes: "/forum/votes",
	"weapon-votes": "/workshop/balance",
	withdrawals: "/orders",
	workshop: "/workshop/mine",
};

/** What a section is called where a player turns its counter on or off. */
export const NEWS_LABEL: Record<
	NewsSection,
	{ description: string; title: string }
> = {
	advent: {
		description: "Today's door, once you can open it.",
		title: "Advent calendar",
	},
	answers: {
		description: "Trade offers of yours that were accepted or declined.",
		title: "Answers to your offers",
	},
	arcade: {
		description:
			"New games and lottery rounds, your farm and the daily bonus in Fort Fortune.",
		title: "Arcade",
	},
	battlepass: {
		description: "A new pass.",
		title: "Battle Passes",
	},
	bought: {
		description: "Items your buy orders bought.",
		title: "Filled buy orders",
	},
	campaign: {
		description: "New campaigns and contract packs.",
		title: "Campaigns",
	},
	"contract-market": {
		description:
			"New contracts on the Contract market, and rewards you can claim.",
		title: "Contract market",
	},
	dailies: {
		description: "The daily reward and weekly playtime rewards.",
		title: "Daily rewards",
	},
	daily: {
		description: "New daily and side contracts.",
		title: "Daily contracts",
	},
	events: {
		description: "New events in the next week.",
		title: "Events",
	},
	giveaways: {
		description: "New giveaways of other players.",
		title: "Giveaways",
	},
	"guild-contracts": {
		description: "Contracts your guild picked for this week.",
		title: "Guild contracts",
	},
	"guild-posts": {
		description: "New posts of other members on your guild's page.",
		title: "Guild posts",
	},
	guilds: {
		description:
			"Guild invites, requests to join your guild and last week's results.",
		title: "Guilds",
	},
	lottery: {
		description: "Results of lotteries you had tickets in.",
		title: "Lottery results",
	},
	messages: {
		description: "Conversations with messages you have not read.",
		title: "Private messages",
	},
	offers: {
		description: "Offers other players sent you, until you answer them.",
		title: "Trade offers",
	},
	orders: {
		description: "Buy orders that ran out, with their credits back.",
		title: "Ended buy orders",
	},
	outpost: {
		description: "New comments on your trades, and trade posts about to end.",
		title: "The Outpost",
	},
	santa: {
		description: "Your gift, once you can open it.",
		title: "Secret Santa",
	},
	shop: {
		description: "Items added to the shop.",
		title: "Shop",
	},
	sold: {
		description: "Listings of yours that sold.",
		title: "Sales",
	},
	supply: {
		description: "Offers that opened or were restocked.",
		title: "Supply Store",
	},
	tickets: {
		description: "Enough reward tickets for Titan+ time.",
		title: "Titan+",
	},
	updates: {
		description: "New blog posts, patch notes and announcements.",
		title: "Updates",
	},
	votes: {
		description: "New community votes you can answer.",
		title: "Votes",
	},
	"weapon-votes": {
		description: "New weapon and subtitle changes you can vote on.",
		title: "Weapon votes",
	},
	withdrawals: {
		description: "TF2 items you withdrew, until you accept them on Steam.",
		title: "Item withdrawals",
	},
	workshop: {
		description: "Answers from staff and new comments on what you sent in.",
		title: "Your Workshop submissions",
	},
};

/** What a section counts: after the number, for one and for more (#1869). */
export const NEWS_COUNTED: Record<NewsSection, readonly [string, string]> = {
	advent: ["new door", "new doors"],
	answers: ["answer to your offers", "answers to your offers"],
	arcade: ["new game or round", "new games and rounds"],
	battlepass: ["new Battle Pass", "new Battle Passes"],
	bought: ["item bought for you", "items bought for you"],
	campaign: ["new campaign", "new campaigns"],
	"contract-market": ["new contract", "new contracts"],
	dailies: ["new reward", "new rewards"],
	daily: ["new daily contract", "new daily contracts"],
	events: ["new event", "new events"],
	giveaways: ["new giveaway", "new giveaways"],
	"guild-contracts": ["new guild contract", "new guild contracts"],
	"guild-posts": ["new guild post", "new guild posts"],
	guilds: ["new guild result", "new guild results"],
	lottery: ["lottery result", "lottery results"],
	messages: [
		"conversation with new messages",
		"conversations with new messages",
	],
	offers: ["new trade offer", "new trade offers"],
	orders: ["buy order that ran out", "buy orders that ran out"],
	outpost: ["trade with new comments", "trades with new comments"],
	santa: ["new gift", "new gifts"],
	shop: ["new item in the shop", "new items in the shop"],
	sold: ["item sold", "items sold"],
	supply: ["new Supply Store offer", "new Supply Store offers"],
	tickets: ["new reward", "new rewards"],
	updates: ["new update", "new updates"],
	votes: ["new vote", "new votes"],
	"weapon-votes": ["new weapon vote", "new weapon votes"],
	withdrawals: ["new item withdrawal", "new item withdrawals"],
	workshop: ["submission with news", "submissions with news"],
};

/** What can wait for the player (#1869): each keeps its "!" until it is done. */
export const NEWS_TODO_KINDS = [
	"advent-door",
	"contract-reward",
	"daily-reward",
	"farm-check-in",
	"farm-harvest",
	"farm-water",
	"fortune-check-in",
	"guild-invite",
	"guild-request",
	"item-offer",
	"mission-changes",
	"post-ending",
	"santa-gift",
	"titan-plus",
	"trade-offer",
	"weekly-reward",
] as const;
export type NewsTodoKind = (typeof NEWS_TODO_KINDS)[number];

/** Why a "!" is there, in a few words, and the page where it is done. */
export const NEWS_TODO: Record<NewsTodoKind, { href: string; text: string }> = {
	"advent-door": { href: "/advent", text: "Today's Advent door is open" },
	"contract-reward": {
		href: "/contracts/market",
		text: "A contract reward is ready",
	},
	"daily-reward": { href: "/dailies", text: "Your daily reward is ready" },
	"farm-check-in": {
		href: "/arcade/farm",
		text: "Your daily farm check-in is open",
	},
	"farm-harvest": {
		href: "/arcade/farm",
		text: "Your crop is ready to harvest",
	},
	"farm-water": {
		href: "/arcade/farm",
		text: "Your water tank is full: water your crop",
	},
	"fortune-check-in": {
		href: "/arcade/fortune",
		text: "Your daily bonus in Fort Fortune is ready",
	},
	"guild-invite": { href: "/guilds", text: "A guild invited you" },
	"guild-request": {
		href: "/guilds",
		text: "Someone asks to join your guild",
	},
	"item-offer": {
		href: "/orders",
		text: "Your withdrawn items wait on Steam",
	},
	"mission-changes": {
		href: "/workshop/mine",
		text: "Staff ask you to change your mission",
	},
	"post-ending": {
		href: "/outpost",
		text: "A trade post of yours ends soon",
	},
	"santa-gift": {
		href: "/secret-santa",
		text: "Your Secret Santa gift is ready to open",
	},
	"titan-plus": {
		href: "/inventory/tickets",
		text: "Your tickets are enough for Titan+",
	},
	"trade-offer": {
		href: "/trading",
		text: "A trade offer waits for your answer",
	},
	"weekly-reward": { href: "/dailies", text: "A weekly reward is ready" },
};

export const NEWS_LIMITS = {
	/** Only this many days back count as new, however long a player was away. */
	days: 30,
	/** Ids sent per section; `count` is always the full number. */
	ids: 100,
	readsPerMinute: 120,
	writesPerMinute: 120,
} as const;

/** One thing that waits for the player, by the id its card has on the page. */
export interface NewsTodo {
	id: string;
	kind: NewsTodoKind;
}

export interface SectionNews {
	/** When the list was worked out: what "seen" is sent back with. */
	at: string;
	/** Something waits for the player: the counter is a "!" until it is done. */
	claim: boolean;
	/** How many are new. */
	count: number;
	id: NewsSection;
	/** The new ones, newest first. */
	ids: string[];
	/** What waits, so the exact card can be marked; absent when nothing does. */
	todo?: NewsTodo[];
}

export interface News {
	/** The sections this player turned off. */
	off: NewsSection[];
	/** Only the sections with something new or something to do. */
	sections: SectionNews[];
}

/** Body of `PUT /api/me/news/seen`. */
export interface NewsSeen {
	at: string;
	section: NewsSection;
}

/** Body of `PUT /api/me/news/shown`. */
export interface NewsShown {
	section: NewsSection;
	shown: boolean;
}
