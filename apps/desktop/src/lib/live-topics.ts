// What each live hint (`@hype/contracts/live`) makes stale in the desktop
// UI. The desktop shows the server list, the signed-in account and the
// sidebar's counters; what it draws with the website's components follows
// the website's own table (site-live.ts).
import type { LiveTopicTable } from "@hype/contracts/live-hints";
import type { QueryKey } from "@tanstack/react-query";

import { keys } from "./keys";

/** Server heartbeats are frequent: refresh the list at most this often. */
export const SERVERS_MIN_GAP_MS = 5000;

/** Every contract topic: what the desktop refreshes, or null for topics it does not show. */
export const liveTopics: LiveTopicTable<QueryKey> = {
	activity: null,
	"admin-activity": null,
	"admin-game-sync": null,
	"admin-key-payments": null,
	"admin-orders": null,
	"admin-rcon": null,
	"admin-seeds": null,
	bingo: null,
	"birthday-gifts": null,
	blackjack: null,
	"bulk-jobs": null,
	"challenge-boards": null,
	challenges: null,
	coinflips: null,
	contracts: { targets: () => [keys.news] },
	crash: null,
	events: null,
	forum: null,
	giveaways: null,
	"group-chats": { targets: () => [keys.news] },
	"group-typing": null,
	"guild-log": null,
	jackpot: null,
	"key-order": null,
	"live-trades": null,
	lottery: null,
	me: { targets: () => [keys.account, keys.notifications] },
	messages: { targets: () => [keys.news] },
	news: { targets: () => [keys.news] },
	orders: null,
	poker: null,
	"post-counts": null,
	"reply-counts": null,
	roulette: null,
	safe: null,
	servers: { minGapMs: SERVERS_MIN_GAP_MS, targets: () => [keys.servers] },
	social: null,
	trades: { targets: () => [keys.news] },
};

/** Identity of a query key (de-duplication). */
export const liveTargetKey = (key: QueryKey): string => JSON.stringify(key);
