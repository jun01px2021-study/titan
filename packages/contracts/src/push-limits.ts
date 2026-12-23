/**
 * Notification categories and limits without zod, for client bundles
 * (`@hype/contracts/push` re-exports them next to its schemas).
 */

/**
 * Notification categories, each with its own push switch. The one list:
 * `@hype/db` exports it as `NOTIFICATION_CATEGORIES`; `items` is the
 * found-items inbox (`@hype/contracts/found`).
 */
export const PUSH_CATEGORIES = [
	"activity",
	"store",
	"forum",
	"support",
	"system",
	"team",
	"market",
	"trading",
	"casino",
	"items",
] as const;
export type PushCategory = (typeof PUSH_CATEGORIES)[number];

/** Notification ids one `shown` / `ids` query may name. */
export const MAX_SHOWN_IDS = 50;
