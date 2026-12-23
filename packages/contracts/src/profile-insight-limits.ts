/** Lists of profile insights without zod, for client bundles (`./profile-insights` re-exports them). */

/** Where a view of a post or a profile came from. */
export const PROFILE_VIEW_SOURCES = [
	"feed",
	"profile",
	"search",
	"guild",
	"discord",
	"launcher",
	"game",
	"outside",
	"other",
] as const;
export type ProfileViewSource = (typeof PROFILE_VIEW_SOURCES)[number];

export const PROFILE_INSIGHT_RANGES = ["7d", "30d", "90d", "all"] as const;
export type ProfileInsightRange = (typeof PROFILE_INSIGHT_RANGES)[number];
export const PROFILE_INSIGHT_DAYS: Record<
	Exclude<ProfileInsightRange, "all">,
	number
> = { "7d": 7, "30d": 30, "90d": 90 };
