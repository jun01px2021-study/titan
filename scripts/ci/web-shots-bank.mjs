// Test data of the Bank's pages for the Web shots workflow: the sets "bank"
// (the trade bot is on, so the gift card shows), "bank-auto" (the automatic
// exchange is on), "bank-no-bot" and "bank-trade" (a started trade) of web-shots-fixtures.mjs.
// No balance here is a real player's, and no write reaches titan.tf.

import { signedInPage } from "./web-shots-signed-in.mjs";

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

/** The automatic exchange: never turned on, or on every Sunday with a history. */
const autoExchange = (on) => ({
	history: on
		? [
				{
					at: "2026-12-20T12:00:03.000Z",
					creditsCents: 16_200,
					gems: 540,
					id: "test-run-3",
					message: null,
					state: "done",
				},
				{
					at: "2026-12-13T12:00:02.000Z",
					creditsCents: 0,
					gems: 0,
					id: "test-run-2",
					message: "You had no gems above the 100 you keep.",
					state: "skipped",
				},
				{
					at: "2026-12-06T12:00:04.000Z",
					creditsCents: 7200,
					gems: 240,
					id: "test-run-1",
					message: null,
					state: "done",
				},
			]
		: [],
	rateCents: 30,
	setting: on
		? {
				keep: 100,
				nextRunAt: "2027-01-03T12:00:00.000Z",
				pausedReason: null,
				rule: { hour: 12, kind: "weekly", weekday: 0 },
				status: "on",
			}
		: null,
});

/** The page of a tab, for which the server asks a visitor to sign in. */
const tabPage = (tab) => async (html) => {
	const path = `\\"callbackURL\\":\\"/bank/${tab}\\"`;
	const page = await signedInPage(`/bank/${tab}`, "ExchangeView")(html);
	return page.replace(path, `${path},\\"tab\\":\\"${tab}\\"`);
};

/** The Bank of a test player: /bank/exchange and /bank/withdraw. */
export const bank =
	(viewer, { auto = false, mode = "bot", trade = false } = {}) =>
	() => {
		let config = null;
		return {
			pages: [tabPage("exchange"), tabPage("withdraw")],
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
				"/api/commerce/exchange/auto": () => autoExchange(auto),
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
					// "paused" = no bot, "orders-paused" = staff paused new orders.
					config = {
						...live,
						botOnline: mode !== "paused",
						mode: mode === "orders-paused" ? "bot" : mode,
						ordersPaused: mode === "orders-paused",
					};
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
