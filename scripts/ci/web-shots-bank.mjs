// Test data of the Bank's pages for the Web shots workflow: the sets "bank"
// (the trade bot is on, so the gift card shows), "bank-no-bot" and
// "bank-trade" (a started trade) of web-shots-fixtures.mjs. "refetch" first.
// No balance here is a real player's, and no write reaches titan.tf.

const GEMS = 640;
const CREDITS = 5_000_000;
const HALF_HOUR_MS = 30 * 60_000;

/** A started trade: Refined Metal for gems, waiting for the player's offer. */
const startedTrade = (config) => ({
	acceptedAt: null,
	bonusMonth: false,
	botOffer: null,
	botSteamId: "0",
	code: "TEST-DATA",
	createdAt: new Date().toISOString(),
	expiresAt: new Date(Date.now() + HALF_HOUR_MS).toISOString(),
	failureReason: null,
	fulfilledAt: null,
	give: "refined",
	id: "test-order",
	itemCount: 3,
	lastDecline: null,
	months: 0,
	payout: 3 * (config?.exchange.gemsPerRefined ?? 900),
	plusUntil: null,
	product: "gems",
	refundedAt: null,
	status: "pending",
	stuck: false,
	tradeOfferId: null,
	tradeUrl: "https://steamcommunity.com/tradeoffer/new/",
});

/** The Bank of a test player: /bank/exchange and /bank/withdraw. */
export const bank =
	(viewer, { mode = "bot", trade = false } = {}) =>
	() => {
		let config = null;
		return {
			reads: {
				"/api/commerce/exchange": () => ({
					hasTradeUrl: true,
					lastActivity: null,
					pendingQueue: 0,
					recent: [],
					stock: {
						key: { priceCents: 0, quantity: 0 },
						refined: { priceCents: 0, quantity: 0 },
					},
					transactions: 0,
					wallets: {
						credits: CREDITS,
						gems: GEMS,
						gemsWithdrawable: GEMS,
						luckycoins: 0,
						xp: 0,
					},
				}),
				"/api/commerce/exchange/metal": () => ({
					creditPackages: [],
					gemsPerRefined: 900,
					last: null,
					maxRefined: 200,
					order: null,
					tradeUrl: null,
					ttlHours: 72,
				}),
				"/api/commerce/exchange/orders": () => ({
					items: [],
					limit: 50,
					page: 1,
					pages: 1,
					pendingCount: 0,
					total: 0,
				}),
				"/api/commerce/exchange/requirements": () => ({
					allowed: true,
					requirements: [
						{ have: 0, key: "dailyLimit", need: 30, state: "met" },
					],
				}),
				"/api/core/viewer": () => ({
					...viewer,
					balances: {
						credits: CREDITS,
						gems: GEMS,
						luckycoins: 0,
						tokens: 0,
					},
				}),
				"/api/tradebot/backpack": () => ({
					backpack: { keys: 2, refined: 12, status: "ok" },
				}),
				"/api/tradebot/config": (live) => {
					config = { ...live, botOnline: mode === "bot", mode };
					return config;
				},
				"/api/tradebot/donations": () => ({
					items: [],
					latest: null,
					total: 0,
					valueCents: 0,
				}),
				"/api/tradebot/orders/current": () => ({
					order: trade ? startedTrade(config) : null,
				}),
				"/api/tradebot/trade-hold": () => ({
					hold: { days: 0, endsAt: null, status: "clear" },
				}),
			},
			writes: [],
		};
	};
