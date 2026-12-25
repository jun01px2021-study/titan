// Staff features whose lowest role the owner can change on /admin/staff/access
// (#498), without zod, for client bundles (schemas: ./staff-access-schemas).
//
// A feature is here only when every one of its staff routes takes its role
// from `requireAccess(key)` (apps/server lib/http.ts). `role` is what applies
// while nothing is saved. The server stores only what the owner changed
// (collection `staff_access`); a key that is not in this list is refused.
//
// Never add: changing access, staff roles, payments and money settings,
// secrets and keys. Those stay on `requireRole`, so nobody can hand them out.

/** Lowest role first. `user` is not a choice: these are staff tools. */
export const STAFF_ACCESS_ROLES = ["mod", "admin", "root"] as const;
export type StaffAccessRole = (typeof STAFF_ACCESS_ROLES)[number];

export interface StaffAccessDefinition {
	/** What the lowest role and everyone above it may do. */
	description: string;
	label: string;
	/** Staff page of the feature, null when it has none. */
	page: string | null;
	/** The whole page is the feature: it opens and shows in the menu with it. */
	pageOpensWithIt: boolean;
	/** Lowest role while the owner has saved nothing. */
	role: StaffAccessRole;
}

export const STAFF_ACCESS = {
	challengeCards: {
		description: "Read the challenge cards of players and remove one.",
		label: "Challenge cards",
		page: "/admin/progression/challenge-cards",
		pageOpensWithIt: true,
		role: "mod",
	},
	chatCommands: {
		description:
			"Add, change and delete the chat commands on /commands. Every moderator can read the page.",
		label: "Chat commands",
		page: "/admin/servers/commands",
		pageOpensWithIt: false,
		role: "admin",
	},
	dailyQuotes: {
		description: "Add, change, switch off and delete the quote of the day.",
		label: "Quote of the day",
		page: "/admin/daily-quotes",
		pageOpensWithIt: true,
		role: "mod",
	},
	discord: {
		description: "Post an announcement on the Discord server.",
		label: "Discord announcements",
		page: "/admin/discord",
		pageOpensWithIt: true,
		role: "mod",
	},
	familyPhoto: {
		description:
			"Pick the server and the weekends of the family photo, and call one off.",
		label: "Family photo",
		page: "/admin/events",
		pageOpensWithIt: false,
		role: "admin",
	},
	forumTags: {
		description: "Add, change, reorder and delete forum categories and tags.",
		label: "Forum tags",
		page: "/admin/forum/tags",
		pageOpensWithIt: true,
		role: "admin",
	},
	gallery: {
		description:
			"Accept and turn down screenshots, stop a player from sending them, and pick map pictures.",
		label: "Screenshots",
		page: "/admin/gallery",
		pageOpensWithIt: true,
		role: "mod",
	},
	helpers: {
		description: "See which players newcomers thank the most, and who did.",
		label: "Helpers",
		page: "/admin/helpers",
		pageOpensWithIt: true,
		role: "mod",
	},
	seasonalEvents: {
		description: "Add, change and delete the events on /events/seasonal.",
		label: "Seasonal events",
		page: "/admin/seasonal-events",
		pageOpensWithIt: true,
		role: "admin",
	},
	siteAlerts: {
		description:
			"Change the alerts on every page and the home page, and the Renown card.",
		label: "Site alerts",
		page: "/admin/alerts",
		pageOpensWithIt: true,
		role: "admin",
	},
	storms: {
		description:
			"Start and call off Overcharge Storms, and change how often they come.",
		label: "Overcharge Storms",
		page: null,
		pageOpensWithIt: false,
		role: "admin",
	},
	tradeCloses: {
		description: "Read where Outpost posts sold, week by week.",
		label: "Outpost sales",
		page: "/admin/commerce/trade-closes",
		pageOpensWithIt: true,
		role: "admin",
	},
	updates: {
		description:
			"Write, change, hide and delete what is new on the site, the servers and Discord.",
		label: "Updates",
		page: "/admin/updates",
		pageOpensWithIt: true,
		role: "mod",
	},
} as const satisfies Record<string, StaffAccessDefinition>;

export type StaffAccessKey = keyof typeof STAFF_ACCESS;

export const STAFF_ACCESS_KEYS = Object.keys(STAFF_ACCESS) as StaffAccessKey[];

/** What the owner saved: only the features they changed. */
export type SavedStaffAccess = Partial<Record<StaffAccessKey, StaffAccessRole>>;

export const isStaffAccessKey = (key: string): key is StaffAccessKey =>
	Object.hasOwn(STAFF_ACCESS, key);

export const isStaffAccessRole = (role: unknown): role is StaffAccessRole =>
	STAFF_ACCESS_ROLES.some((known) => known === role);

/** Lowest role that may use a feature: the saved one, or the built-in one. */
export const accessRole = (
	key: StaffAccessKey,
	saved: SavedStaffAccess | null | undefined
): StaffAccessRole => saved?.[key] ?? STAFF_ACCESS[key].role;

/** One staff action the server guards, from its route table. */
export interface StaffAction {
	/** `METHOD /api/path`. */
	id: string;
	role: StaffAccessRole;
	summary: string;
}

/** A feature the owner can change (`GET /api/admin/access`). */
export interface StaffAccessRow {
	/** The routes this setting decides. */
	actions: StaffAction[];
	default: StaffAccessRole;
	key: StaffAccessKey;
	role: StaffAccessRole;
}

/** Staff actions with a fixed role, by part of the API. */
export interface FixedStaffActions {
	actions: StaffAction[];
	area: string;
}

/** `GET /api/admin/access`. */
export interface StaffAccessView {
	features: StaffAccessRow[];
	fixed: FixedStaffActions[];
}

/** `PUT /api/admin/access/:key`. */
export interface StaffAccessChange {
	key: StaffAccessKey;
	role: StaffAccessRole;
}
