import type { SubNavItem } from "@/components/site/sub-nav";

/**
 * The four player boards keep the chosen scope (`?region=` / `?country=`)
 * from tab to tab; the standings and the Couples tab have no scope. Kept out
 * of sub-nav.tsx: a server component cannot read a value exported by a client
 * module.
 */
export const LEADERBOARD_NAV: SubNavItem[] = [
	{ exact: true, href: "/leaderboards", title: "Overall" },
	{ href: "/leaderboards/seasons", title: "Seasons" },
	{ href: "/leaderboards/activity", title: "Activity" },
	// Ranks everyone (no region or country scope).
	{ href: "/leaderboards/playtime", plain: true, title: "Time played" },
	{ href: "/leaderboards/arcade", title: "Arcade" },
	{ href: "/leaderboards/bounties", plain: true, title: "Bounties" },
	{ href: "/leaderboards/countries", plain: true, title: "Countries" },
	{ href: "/leaderboards/dodgeball", title: "Dodgeball League" },
	{ href: "/leaderboards/titles", plain: true, title: "Most titles" },
	{ href: "/leaderboards/richest", plain: true, title: "Richest" },
	{ href: "/guilds", plain: true, title: "Guilds" },
	// A tab of the Overall page (the old /couples page redirects there).
	{ href: "/leaderboards?tab=couples", plain: true, title: "Couples" },
];
