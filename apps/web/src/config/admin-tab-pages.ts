/**
 * The staff pages that are tabs of one another (#1637): the one list behind
 * their tabs, each page's title, the console search
 * (components/admin/search/admin-tab-entries.ts) and the redirects of the old
 * `?tab=` links (lib/addresses/account.ts).
 */
interface AdminTabPage {
	description: string;
	label: string;
	path: string;
	title: string;
}

export const KEY_PAYMENT_PAGES = {
	orders: {
		description: "Trade bot orders",
		label: "Orders",
		path: "/admin/commerce/key-payments",
		title: "Key payments",
	},
	payments: {
		description: "Keys and metal the trade bot received",
		label: "Payments",
		path: "/admin/commerce/key-payments/payments",
		title: "Payments · Key payments",
	},
	trades: {
		description: "Held, pending, reversed and failed bot trades",
		label: "Trade cases",
		path: "/admin/commerce/key-payments/trades",
		title: "Trade cases · Key payments",
	},
	donations: {
		description: "Items given to the trade bot",
		label: "Donations",
		path: "/admin/commerce/key-payments/donations",
		title: "Donations · Key payments",
	},
	payouts: {
		description: "Withdrawals the trade bot sends",
		label: "Cash-outs",
		path: "/admin/commerce/key-payments/payouts",
		title: "Cash-outs · Key payments",
	},
} as const satisfies Record<string, AdminTabPage>;

export type KeyPaymentTab = keyof typeof KEY_PAYMENT_PAGES;

export const SUPPLY_ADMIN_PAGES = {
	offers: {
		description: "Offers Titan sells",
		label: "Offers",
		path: "/admin/supply",
		title: "Supply Store admin",
	},
	orders: {
		description: "Orders waiting for delivery",
		label: "Order queue",
		path: "/admin/supply/orders",
		title: "Order queue · Supply Store",
	},
	rotation: {
		description: "Rare items added every day",
		label: "Daily rotation",
		path: "/admin/supply/rotation",
		title: "Daily rotation · Supply Store",
	},
} as const satisfies Record<string, AdminTabPage>;

export type SupplyAdminTab = keyof typeof SUPPLY_ADMIN_PAGES;

export const FORUM_ADMIN_PAGES = {
	threads: {
		description: "Every thread",
		label: "Threads",
		path: "/admin/forum",
		title: "Forum",
	},
	replies: {
		description: "Every reply: find, remove and restore",
		label: "Replies",
		path: "/admin/forum/replies",
		title: "Replies · Forum",
	},
	categories: {
		description: "The forum's categories and their order",
		label: "Categories",
		path: "/admin/forum/categories",
		title: "Categories · Forum",
	},
} as const satisfies Record<string, AdminTabPage>;

export type ForumAdminTab = keyof typeof FORUM_ADMIN_PAGES;

export const MAP_ADMIN_PAGES = {
	requests: {
		description: "Maps players asked for",
		label: "Map requests",
		path: "/admin/servers/maps",
		title: "Maps · Servers admin",
	},
	library: {
		description: "The maps the Maps page shows",
		label: "Map library",
		path: "/admin/servers/maps/library",
		title: "Map library · Servers admin",
	},
} as const satisfies Record<string, AdminTabPage>;

export type MapAdminTab = keyof typeof MAP_ADMIN_PAGES;

export const BOUNTY_QUEUE_PAGES = {
	pending: {
		description: "Bounties waiting for review",
		label: "Pending",
		path: "/admin/progression/player-contracts",
		title: "Player bounties",
	},
	live: {
		description: "Bounties players can take now",
		label: "Live",
		path: "/admin/progression/player-contracts/live",
		title: "Live · Player bounties",
	},
	reported: {
		description: "Bounties players reported",
		label: "Reported",
		path: "/admin/progression/player-contracts/reported",
		title: "Reported · Player bounties",
	},
	ended: {
		description: "Bounties that are over",
		label: "Ended",
		path: "/admin/progression/player-contracts/ended",
		title: "Ended · Player bounties",
	},
} as const satisfies Record<string, AdminTabPage>;

export const TICKET_QUEUE_PAGES = {
	support: {
		description: "Tickets of the Support queue",
		label: "Support",
		path: "/admin/support/tickets",
		title: "Support Tickets",
	},
	maps: {
		description: "Tickets of the Maps queue",
		label: "Maps",
		path: "/admin/support/tickets/maps",
		title: "Maps · Support Tickets",
	},
} as const satisfies Record<string, AdminTabPage>;

export const WORKSHOP_REVIEW_PAGES = {
	submissions: {
		description: "Staff votes on submissions, missions and balance changes",
		label: "Submissions",
		path: "/admin/workshop-reviews",
		title: "Workshop reviews",
	},
	votes: {
		description: "Community votes waiting for review",
		label: "Community votes",
		path: "/admin/workshop-reviews/votes",
		title: "Community votes · Workshop reviews",
	},
} as const satisfies Record<string, AdminTabPage>;

export type WorkshopReviewTab = keyof typeof WORKSHOP_REVIEW_PAGES;
