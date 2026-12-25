import { QueryClient } from "@tanstack/react-query";

/**
 * What a page of the website reads on its server before it draws (a group
 * chat, #2034): `router.refresh()` reads these again (next/navigation.ts).
 */
export const SITE_PAGE_KEY = ["site-page"] as const;

/**
 * The website's queries (the Feed, the player card) keep their own cache:
 * their keys ("game", "servers") would meet the launcher's, and a new account
 * must not see the last one's (components/player-card-layer.tsx clears it).
 */
export const siteQueries = new QueryClient({
	defaultOptions: {
		mutations: { networkMode: "always" },
		queries: {
			networkMode: "always",
			refetchOnWindowFocus: false,
			retry: 1,
			staleTime: 15_000,
		},
	},
});
