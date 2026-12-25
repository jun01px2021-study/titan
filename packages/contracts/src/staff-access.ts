// Staff features whose lowest role the owner can change on /admin/staff/access
// (#498), without zod, for client bundles (schemas: ./staff-access-schemas).
//
// A feature is here only when every one of its staff routes takes its role
// from `requireAccess(key)` (apps/server lib/http.ts). `role` is what applies
// while nothing is saved. The server stores only what the owner changed
// (collection `staff_access`); a key that is not in this list is refused.
//
// Every staff page loads this file for its menu, so the names and lines of the
// features are in ./staff-access-text.
//
// Never add: changing access, staff roles, payments and money settings,
// secrets and keys. Those stay on `requireRole`, so nobody can hand them out.

/** Lowest role first. `user` is not a choice: these are staff tools. */
export const STAFF_ACCESS_ROLES = ["mod", "admin", "root"] as const;
export type StaffAccessRole = (typeof STAFF_ACCESS_ROLES)[number];

export interface StaffAccessDefinition {
	/** Staff page of the feature, null when it has none. */
	page: string | null;
	/** The whole page is the feature: it opens and shows in the menu with it. */
	pageOpensWithIt: boolean;
	/** Lowest role while the owner has saved nothing. */
	role: StaffAccessRole;
}

export const STAFF_ACCESS = {
	challengeCards: {
		page: "/admin/progression/challenge-cards",
		pageOpensWithIt: true,
		role: "mod",
	},
	chatCommands: {
		page: "/admin/servers/commands",
		pageOpensWithIt: false,
		role: "admin",
	},
	chatReplace: {
		page: "/admin/chat-replace",
		pageOpensWithIt: true,
		role: "mod",
	},
	dailyQuotes: {
		page: "/admin/daily-quotes",
		pageOpensWithIt: true,
		role: "mod",
	},
	discord: {
		page: "/admin/discord",
		pageOpensWithIt: true,
		role: "mod",
	},
	familyPhoto: {
		page: "/admin/events",
		pageOpensWithIt: false,
		role: "admin",
	},
	forumTags: {
		page: "/admin/forum/tags",
		pageOpensWithIt: true,
		role: "admin",
	},
	gallery: {
		page: "/admin/gallery",
		pageOpensWithIt: true,
		role: "mod",
	},
	helpers: {
		page: "/admin/helpers",
		pageOpensWithIt: true,
		role: "mod",
	},
	seasonalEvents: {
		page: "/admin/seasonal-events",
		pageOpensWithIt: true,
		role: "admin",
	},
	siteAlerts: {
		page: "/admin/alerts",
		pageOpensWithIt: true,
		role: "admin",
	},
	storms: {
		page: null,
		pageOpensWithIt: false,
		role: "admin",
	},
	tradeCloses: {
		page: "/admin/commerce/trade-closes",
		pageOpensWithIt: true,
		role: "admin",
	},
	updates: {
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
