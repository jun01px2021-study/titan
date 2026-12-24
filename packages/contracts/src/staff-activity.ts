// The owner's activity overview of the team (#242): what every staff member
// did in the last 7 or 30 days, side by side. GET /api/admin/staff/activity
// (apps/server/src/services/admin/staff-activity.ts), owners only. The numbers
// come from the same Team XP rows as one person's Staff profile
// (./staff-profile.ts).
import type { AdminXpSource } from "./admin-xp";

/** The periods the overview can show, in days. The first is the default. */
export const STAFF_ACTIVITY_DAYS = [7, 30] as const;
export type StaffActivityDays = (typeof STAFF_ACTIVITY_DAYS)[number];

/**
 * The kinds of action, in the order they are shown. Every source that is a
 * staff action is in exactly one (staff-activity.test.ts).
 */
export const STAFF_ACTIVITY_TYPES = [
	{ id: "bans", label: "Bans", sources: ["ban"] },
	{ id: "mutes", label: "Mutes", sources: ["mute", "gag"] },
	{ id: "kicks", label: "Kicks", sources: ["kick"] },
	{ id: "warnings", label: "Warnings", sources: ["warn"] },
	{ id: "tickets", label: "Tickets", sources: ["report"] },
	{ id: "appeals", label: "Appeals", sources: ["appeal"] },
	{ id: "content", label: "Content", sources: ["gallery", "removal"] },
	{ id: "discord", label: "Discord", sources: ["discord_mod"] },
	{ id: "other", label: "Other", sources: ["event", "server_issue"] },
] as const satisfies readonly {
	id: string;
	label: string;
	sources: readonly AdminXpSource[];
}[];
export type StaffActivityType = (typeof STAFF_ACTIVITY_TYPES)[number]["id"];

/** Actions per kind; every kind is there, 0 when nothing was done. */
export type StaffActivityCounts = Record<StaffActivityType, number>;

export interface StaffActivityMember {
	/** In the period. */
	actions: StaffActivityCounts;
	/** Open now, whatever the period. */
	followups: {
		/** Written by them, waiting for an owner to read it. */
		review: number;
		/** Asked of them and not written yet, or sent back. */
		waiting: number;
	};
	/** On the game servers in the period; null without a SteamID. */
	hours: number | null;
	id: string;
	/** Their Steam picture, whatever avatar they chose on the site. */
	image: string | null;
	/** ISO date of the last action ever, not only in the period; null = never. */
	lastActionAt: string | null;
	/** Without chat colour tags. */
	name: string;
	role: string;
	steamId: string;
	/** All of `actions` together. */
	total: number;
}

export interface StaffActivity {
	days: StaffActivityDays;
	/** Everyone with a staff role, by name, also who did nothing. */
	items: StaffActivityMember[];
}
