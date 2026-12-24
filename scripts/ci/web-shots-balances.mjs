// Test data of the player's own balances for the Web shots workflow, the
// sets "wallet", "tickets" and "safe-try" of web-shots-fixtures.mjs. No write reaches
// titan.tf.

import { TICKETS_WAITING } from "./web-shots-tickets.mjs";

/** A test wallet's closing balances for 30 days, ending on `balance`. */
const walletSeries = (balance) =>
	Array.from({ length: 30 }, (_, day) =>
		Math.round(balance * (0.55 + (0.45 * day) / 29 + 0.04 * Math.sin(day)))
	).with(-1, balance);

const testWallet = (currency, balance, change24h) => ({
	balance,
	change24h,
	currency,
	series: walletSeries(balance),
});

/** The balance chip's wallet ("refetch" first, then press the chip). */
export const wallet = (viewer) => () => ({
	reads: {
		"/api/commerce/tickets": () => ({
			balance: 3,
			earned: 13,
			pending: TICKETS_WAITING(),
			plusLifetime: false,
			plusUntil: null,
			settings: { perReport: 1, perWorkshop: 3, redeemCost: 10, redeemDays: 7 },
			spent: 10,
		}),
		"/api/commerce/wallets": () => ({
			days: 30,
			wallets: [
				testWallet("credits", 5_000_000, 125_000),
				testWallet("gems", 640, 40),
				testWallet("luckycoins", 1200, -300),
				testWallet("tickets", 3, 1),
			],
		}),
		"/api/core/viewer": () => ({
			...viewer,
			balances: {
				credits: 5_000_000,
				gems: 640,
				luckycoins: 1200,
				tickets: 3,
				tokens: 0,
			},
		}),
	},
	writes: [],
});

const DAY_MS = 24 * 60 * 60_000;
const daysAgo = (days) => new Date(Date.now() - days * DAY_MS).toISOString();

/** Newest first: [days ago, reason, text, change, balance after]. */
const TICKET_ROWS = [
	[0.1, "report.approved", "Report approved", 1, 3],
	[2, "report.reversed", "Report approval reversed", -1, 2],
	[3, "report.approved", "Report approved", 1, 3],
	[8, "redeem.plus", "Redeemed for Titan+", -10, 2],
	[12, "workshop.accepted", "Workshop item accepted", 3, 12],
	[20, "workshop.accepted", "Workshop item accepted", 9, 9],
];

const ticketDay = (ago) => {
	const date = daysAgo(ago).slice(0, 10);
	const rows = TICKET_ROWS.filter(([days]) => daysAgo(days).startsWith(date));
	const sum = (sign) =>
		rows.reduce((all, row) => all + Math.max(0, sign * row[3]), 0);
	const last = TICKET_ROWS.find(([days]) => daysAgo(days).slice(0, 10) <= date);
	return { balance: last?.[4] ?? 0, date, in: sum(1), out: sum(-1) };
};

/** The wallet set and a ledger of tickets only, whatever currency is asked. */
export const tickets = (viewer) => () => {
	const { reads, writes } = wallet(viewer)();
	return {
		reads: {
			...reads,
			"/api/commerce/ledger": () => ({
				items: TICKET_ROWS.map(
					([days, reason, text, delta, balanceAfter], index) => ({
						balanceAfter,
						createdAt: daysAgo(days),
						currency: "tickets",
						delta,
						group: reason === "redeem.plus" ? "shop" : "rewards",
						href: null,
						id: `test-ticket-row-${index}`,
						reason,
						text,
					})
				),
				nextCursor: null,
			}),
			"/api/commerce/ledger/chart": () => ({
				currency: "tickets",
				days: Array.from({ length: 30 }, (_, day) => ticketDay(29 - day)),
			}),
		},
		writes,
	};
};

const TRY_CODE = /^\/api\/casino\/safe\/try$/;

/** Trying a wrong code at Break the Safe ("refetch" first); the safe is live. */
export const safeTry = (viewer) => () => {
	const cost = 5;
	let luckycoins = 1200;
	let pot = 0;
	const tried = [];
	return {
		reads: {
			"/api/casino/safe": (live) => {
				pot = Math.max(pot, live.safe.pot);
				return {
					...live,
					luckycoins,
					myAttempts: tried.length,
					safe: { ...live.safe, pot },
					triedCodes: [...live.triedCodes, ...tried],
				};
			},
			"/api/core/viewer": () => ({
				...viewer,
				balances: { credits: 5_000_000, gems: 0, luckycoins, tokens: 0 },
			}),
		},
		writes: [
			{
				answer: (_match, { code }) => {
					tried.push(code);
					luckycoins -= cost;
					pot += 300;
					return { exploded: false, luckycoins, pot, result: "failed" };
				},
				method: "POST",
				path: TRY_CODE,
			},
		],
	};
};
