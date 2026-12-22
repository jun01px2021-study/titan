/**
 * Tabs of /u/[steamId]; the active one lives in `?tab=` (linked from
 * notifications). "comments" is the Guestbook (comments on the profile
 * itself); "replies" the player's replies on other people's posts (#965).
 */
export const PROFILE_TABS = [
	"activity",
	"replies",
	"forum",
	"achievements",
	"statistics",
	"analysis",
	"sessions",
	"trades",
	"comments",
	"chat",
] as const;

export type ProfileTab = (typeof PROFILE_TABS)[number];

/** `?tab=` → a known tab (default: activity). */
export const parseProfileTab = (raw: unknown): ProfileTab =>
	PROFILE_TABS.includes(raw as ProfileTab) ? (raw as ProfileTab) : "activity";
