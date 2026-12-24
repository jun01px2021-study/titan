import { QueryClient } from "@tanstack/react-query";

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
