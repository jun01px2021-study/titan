// What a player signed in from the game (scope `game-motd`) may not read
// (#1561). lib/in-game/decision.ts says how the lists work; what loads in game
// is in ./reads.ts.

/**
 * Account data, sessions, linked accounts, contact email, payment details,
 * secrets and other devices: these need the normal Steam sign-in.
 */
export const READS_NEED_STEAM: readonly string[] = [
	"GET /api/commerce/billing",
	"GET /api/commerce/checkouts/:checkoutId",
	"GET /api/core/account",
	"GET /api/core/account/export/:id",
	"GET /api/core/bans/appeal",
	"GET /api/core/email/unsubscribe",
	"GET /api/core/me/game",
	"GET /api/core/notifications/launcher",
	"GET /api/core/push-tokens",
	"GET /api/core/sessions",
	"GET /api/core/settings/connections",
	"GET /api/core/settings/email",
	"GET /api/market/trades/steam/:steamId",
	"GET /api/market/trades/url",
	"GET /api/oauth-apps",
	"GET /api/oauth-apps/:clientId/consent",
	"GET /api/oauth-apps/connected",
	"GET /api/servers/sponsor/templates",
	"GET /api/servers/sponsored/:id",
	"GET /api/servers/sponsored/:id/machine",
	"GET /api/servers/sponsored/:id/maps",
	"GET /api/servers/sponsored/:id/plugins",
	"GET /api/servers/sponsored/mine",
	"GET /api/support/startups/invoices",
	"GET /api/support/startups/invoices/:number",
	"GET /api/support/startups/servers",
	"GET /api/support/startups/servers/:number",
];

/**
 * Staff pages whose path also fits an entry above ("/events/:id"). They are no
 * player routes, so they are in no list; naming them here keeps them refused.
 */
export const STAFF_READS: readonly string[] = [
	"GET /api/events/admin",
	"GET /api/events/challenge-sets",
];
