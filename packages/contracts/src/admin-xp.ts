// Admin XP (#1164): staff earn XP for moderation and community work, kept as
// a ledger (one row per grant or take-back, `adminxpevents`). The total, the
// level and the rank come from the ledger. Shared by the API
// (apps/server/src/services/admin-xp), the staff console (/admin/admin-xp),
// the public badges and the game servers' chat tag.

/** Ranks, lowest first. */
export const ADMIN_RANKS = [
	"recruit",
	"warden",
	"sentinel",
	"marshal",
	"overseer",
	"paragon",
] as const;
export type AdminRank = (typeof ADMIN_RANKS)[number];

export const ADMIN_RANK_NAMES: Record<AdminRank, string> = {
	marshal: "Marshal",
	overseer: "Overseer",
	paragon: "Paragon",
	recruit: "Recruit",
	sentinel: "Sentinel",
	warden: "Warden",
};

/**
 * Each rank's colour on the site: the rank badge's symbol
 * (web components/admin-xp/rank-badge.tsx) and the rank title (#945). At
 * least 3:1 contrast on the light and the dark page.
 */
export const ADMIN_RANK_COLORS: Record<AdminRank, string> = {
	marshal: "#c2621a",
	overseer: "#8a45ee",
	paragon: "#b8860b",
	recruit: "#6b7280",
	sentinel: "#0f9488",
	warden: "#2b7fd0",
};

/** First level of each rank (1-4 Recruit, 5-9 Warden, … 30+ Paragon). */
export const ADMIN_RANK_MIN_LEVEL: Record<AdminRank, number> = {
	marshal: 15,
	overseer: 20,
	paragon: 30,
	recruit: 1,
	sentinel: 10,
	warden: 5,
};

/** XP a level starts at: 50·L·(L−1) (L2 = 100, L5 = 1 000, L10 = 4 500). */
export function adminXpForLevel(level: number): number {
	const l = Math.max(1, Math.floor(level));
	return 50 * l * (l - 1);
}

/** The level an XP total is at (1 for 0 XP or less). */
export function adminLevelForXp(xp: number): number {
	if (!(xp > 0)) {
		return 1;
	}
	let level = Math.max(1, Math.floor((1 + Math.sqrt(1 + xp / 12.5)) / 2));
	// Guard the float root at exact boundaries.
	while (adminXpForLevel(level + 1) <= xp) {
		level += 1;
	}
	while (level > 1 && adminXpForLevel(level) > xp) {
		level -= 1;
	}
	return level;
}

export function adminRankForLevel(level: number): AdminRank {
	let rank: AdminRank = "recruit";
	for (const r of ADMIN_RANKS) {
		if (level >= ADMIN_RANK_MIN_LEVEL[r]) {
			rank = r;
		}
	}
	return rank;
}

/**
 * Public badge. `level` only when the viewer is staff, except on the public
 * profile, which shows everyone the level and the XP total (#1203).
 */
export interface AdminBadge {
	/** XP and actions per source, only on the public profile, so every number can be traced (#1202). */
	bySource?: AdminXpSourceTotal[];
	level?: number;
	rank: AdminRank;
	rankName: string;
	/** Ledger total, only on the public profile. */
	xp?: number;
}

/** One source's share of a staff member's XP: what it paid and how many actions counted. */
export interface AdminXpSourceTotal {
	count: number;
	source: AdminXpSource;
	xp: number;
}

export const ADMIN_XP_SOURCES = [
	"report",
	"appeal",
	"ban",
	"mute",
	"gag",
	"warn",
	"kick",
	"gallery",
	"removal",
	"server_time",
	"event",
	"server_issue",
	"discord_mod",
	"discord_activity",
] as const;
export type AdminXpSource = (typeof ADMIN_XP_SOURCES)[number];

/** Base XP per action, before diminishing returns. */
export const ADMIN_XP_BASE: Record<AdminXpSource, number> = {
	appeal: 25,
	ban: 15,
	discord_activity: 10,
	discord_mod: 5,
	event: 100,
	gag: 8,
	gallery: 6,
	kick: 4,
	mute: 8,
	removal: 5,
	report: 20,
	server_issue: 30,
	server_time: 10,
	warn: 5,
};

export const ADMIN_XP_SOURCE_NAMES: Record<AdminXpSource, string> = {
	appeal: "Ban appeals decided",
	ban: "Bans",
	discord_activity: "Days active on Discord",
	discord_mod: "Discord moderation",
	event: "Events hosted",
	gag: "Gags",
	gallery: "Gallery decisions",
	kick: "Kicks",
	mute: "Mutes",
	removal: "Spam removed",
	report: "Reports and tickets closed",
	server_issue: "Server issues",
	server_time: "Time on servers",
	warn: "Warnings",
};

/** Hard cap across all sources per staff member per UTC day. */
export const ADMIN_XP_DAILY_CAP = 400;
/** Server time pays per this many minutes with a human player on. */
export const ADMIN_XP_SERVER_TIME_BLOCK_MIN = 30;
/** Server time pays at most this much per UTC day. */
export const ADMIN_XP_SERVER_TIME_DAILY_CAP = 60;
/** Only the first action on the same target within this window pays. */
export const ADMIN_XP_SAME_TARGET_MS = 24 * 60 * 60 * 1000;
/** An unban by other staff within this window takes the ban's XP back. */
export const ADMIN_XP_OVERTURN_MS = 24 * 60 * 60 * 1000;
/** An unmute / ungag by other staff within this window takes the mute's or gag's XP back. */
export const ADMIN_XP_COMM_OVERTURN_MS = 60 * 60 * 1000;
/** Reversing your own action within this window takes it back. */
export const ADMIN_XP_SELF_UNDO_MS = 10 * 60 * 1000;

/**
 * Diminishing returns: per staff, per source, per UTC day, actions 1-10 pay
 * full, 11-20 half, then a quarter. `nth` is 1-based. Rounded down, at least
 * 1 while the base is positive.
 */
export function adminXpAfterDiminishing(base: number, nth: number): number {
	if (base <= 0) {
		return 0;
	}
	if (nth <= 10) {
		return base;
	}
	const factor = nth <= 20 ? 0.5 : 0.25;
	return Math.max(1, Math.floor(base * factor));
}

export interface AdminXpSummary {
	bySource: AdminXpSourceTotal[];
	level: number;
	/** The staff member's name (the API always sends it). */
	name?: string;
	nextLevelXp: number;
	rank: AdminRank;
	rankName: string;
	/** SteamID64, null without one (the API always sends it). */
	steamId?: string | null;
	today: { xp: number; cap: number };
	userId: string;
	xp: number;
}

export interface AdminXpEventRow {
	createdAt: string;
	id: string;
	reason: string;
	revoked: boolean;
	source: AdminXpSource;
	sourceId: string;
	where: string;
	xp: number;
}

/** Badge for an XP total (`level` only for staff viewers). */
export function adminBadgeForXp(
	xp: number,
	{ viewerIsStaff }: { viewerIsStaff: boolean }
): AdminBadge {
	const level = adminLevelForXp(xp);
	const rank = adminRankForLevel(level);
	return {
		rank,
		rankName: ADMIN_RANK_NAMES[rank],
		...(viewerIsStaff ? { level } : {}),
	};
}
