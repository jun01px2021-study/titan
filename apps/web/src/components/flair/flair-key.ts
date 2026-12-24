/**
 * The viewer's own Flair (`GET /api/flair/mine`): what they own and wear. No
 * live topic refreshes it, so it is not in lib/live/query-keys. A file of its
 * own: the menus on every page need the key, not the Flair catalogue.
 */
export const MY_FLAIR_QUERY_KEY = ["flair", "mine"] as const;
