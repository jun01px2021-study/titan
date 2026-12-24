// The fields whose changes make a live hint, for the tables where most fields
// are of no interest to an open page (topic-routes.ts).
import { CURRENCY_FIELDS } from "@hype/db";

/** Fields of a game server the server browser shows. */
export const SERVER_LISTING_FIELDS = [
	"address",
	"alias",
	"countryId",
	"enabled",
	"featured",
	"flagId",
	"host",
	"locked",
	"nodeId",
	"region",
	"suspendedAt",
	"tags",
] as const;

/** Fields of a game server only the staff sync page shows. */
export const SERVER_STAFF_FIELDS = [
	"budgets",
	"capabilities",
	"devSteamIds",
	"suspendReason",
	"trust",
] as const;

/** Profile fields of the viewer summary (`GET /api/core/viewer`). */
export const VIEWER_PROFILE_FIELDS = [
	...CURRENCY_FIELDS,
	"activityStreak",
	"avatar",
	"daily",
	// The account button wears it, in the launcher and other open pages (#1604).
	"flair",
	"name",
	"nameColor",
	// The launcher and other open pages follow these switches (#1532).
	"notificationPrefs",
	"plusUntil",
	"score",
	// Set on joining a game server, cleared on leaving: `Me.playing` (#758).
	"status",
	"username",
] as const;
