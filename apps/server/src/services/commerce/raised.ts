// Everything supporters paid in a period, in US dollars (titantf/titan#954):
// the "raised" side of the server cost card and the Titan+ goal.
//
// Sources, each counted once:
//   - plus:      Titan+ paid by card (Polar) or with TF2 keys (both write a
//                PaymentOrder with slug "titan-plus"), and Titan+ staff
//                recorded by hand (a Donation with no PaymentOrder).
//   - shop:      every other card payment (gift cards, EXP packs, TF2 item
//                orders) and gems or credits bought with keys or Refined Metal.
//   - donations: items given to the trade bot for nothing, at the site's key
//                and Refined Metal price of that day (TradeBotDonation.valueCents),
//                and hand-recorded donations that are not Titan+.
//   - sponsors:  paid sponsored-server invoices.
// Refunds are taken off. Money in another currency is counted at the stored
// rate of the day it was paid (./fx-rates); a currency with no stored rate is
// reported apart rather than guessed.
import {
	DonationModel,
	KeyPaymentModel,
	PaymentOrderModel,
	StartupInvoiceModel,
	TradeBotDonationModel,
} from "@hype/db";

import { getStock } from "./exchange";
import { ensureRates, type RateBook, toUsdCents } from "./fx-rates";

export const RAISED_SOURCES = [
	"plus",
	"shop",
	"donations",
	"sponsors",
] as const;
export type RaisedSource = (typeof RAISED_SOURCES)[number];

/** Money of one source, currency and day. */
export interface PaymentBucket {
	cents: number;
	currency: string;
	day: string;
	source: RaisedSource;
}

const DAY = { format: "%Y-%m-%d", timezone: "UTC" };

interface Grouped {
	_id: { currency?: string | null; day: string; kind?: string | null };
	cents: number;
}

async function cardPayments(from: Date, to: Date): Promise<PaymentBucket[]> {
	const rows = await PaymentOrderModel.aggregate<Grouped>([
		{ $match: { status: { $in: ["fulfilled", "partially_refunded"] } } },
		{ $addFields: { paidAt: { $ifNull: ["$fulfilledAt", "$createdAt"] } } },
		{ $match: { paidAt: { $gte: from, $lt: to } } },
		{
			$group: {
				_id: {
					currency: { $toUpper: { $ifNull: ["$currency", "USD"] } },
					day: { $dateToString: { ...DAY, date: "$paidAt" } },
					kind: "$slug",
				},
				cents: {
					$sum: {
						$subtract: [
							{ $ifNull: ["$amountCents", 0] },
							{ $ifNull: ["$refundedCents", 0] },
						],
					},
				},
			},
		},
	]);
	return rows.map((r) => ({
		cents: r.cents,
		currency: r._id.currency ?? "USD",
		day: r._id.day,
		source: r._id.kind === "titan-plus" ? "plus" : "shop",
	}));
}

/** Donations recorded by hand (the ones with a PaymentOrder are counted there). */
async function handDonations(from: Date, to: Date): Promise<PaymentBucket[]> {
	const rows = await DonationModel.aggregate<Grouped>([
		{
			$match: {
				date: { $gte: from, $lt: to },
				paymentOrderId: { $exists: false },
			},
		},
		{
			$group: {
				_id: {
					currency: { $toUpper: { $ifNull: ["$currency", "SGD"] } },
					day: { $dateToString: { ...DAY, date: "$date" } },
					kind: { $ifNull: ["$type", "plus"] },
				},
				cents: { $sum: "$amountCents" },
			},
		},
	]);
	return rows.map((r) => ({
		cents: r.cents,
		currency: r._id.currency ?? "SGD",
		day: r._id.day,
		source: r._id.kind === "plus" ? "plus" : "donations",
	}));
}

/** Gems and credits bought with keys or Refined Metal, at today's site price. */
async function itemPayments(from: Date, to: Date): Promise<PaymentBucket[]> {
	const rows = await KeyPaymentModel.aggregate<{
		_id: string;
		keys: number;
		refined: number;
	}>([
		{
			$match: {
				paymentOrderId: { $exists: false },
				receivedAt: { $gte: from, $lt: to },
				"refund.reason": { $exists: false },
				source: { $in: ["bot", "manual"] },
			},
		},
		{
			$group: {
				_id: { $dateToString: { ...DAY, date: "$receivedAt" } },
				keys: { $sum: "$keys" },
				refined: { $sum: "$refined" },
			},
		},
	]);
	if (rows.length === 0) {
		return [];
	}
	const stock = await getStock();
	return rows.map((r) => ({
		cents: r.keys * stock.key.priceCents + r.refined * stock.refined.priceCents,
		currency: "USD",
		day: r._id,
		source: "shop",
	}));
}

async function usdRows(
	source: RaisedSource,
	pipeline: Promise<{ _id: string; cents: number }[]>
): Promise<PaymentBucket[]> {
	const rows = await pipeline;
	return rows
		.filter((r) => r.cents > 0 && r._id)
		.map((r) => ({ cents: r.cents, currency: "USD", day: r._id, source }));
}

function botDonations(from: Date, to: Date) {
	return usdRows(
		"donations",
		TradeBotDonationModel.aggregate([
			{ $match: { receivedAt: { $gte: from, $lt: to }, state: "received" } },
			{
				$group: {
					_id: { $dateToString: { ...DAY, date: "$receivedAt" } },
					cents: { $sum: "$valueCents" },
				},
			},
		])
	);
}

/** The paid sponsored-server invoices of a period (also /admin/commerce/ad-earnings). */
export const paidSponsorInvoices = (from: Date, to: Date) => ({
	paidAt: { $gte: from, $lt: to },
	// "pending_setup" is paid, waiting for the server to be set up.
	status: { $in: ["paid", "pending_setup"] },
});

function sponsorInvoices(from: Date, to: Date) {
	return usdRows(
		"sponsors",
		StartupInvoiceModel.aggregate([
			{ $match: paidSponsorInvoices(from, to) },
			{
				$group: {
					// priceCents is the invoice total (the invoice page shows it as the total).
					_id: { $dateToString: { ...DAY, date: "$paidAt" } },
					cents: { $sum: "$priceCents" },
				},
			},
		])
	);
}

/** Every payment from `from` (inclusive) to `to` (exclusive), by source, currency and day. */
export async function paymentsBetween(
	from: Date,
	to: Date
): Promise<PaymentBucket[]> {
	const parts = await Promise.all([
		cardPayments(from, to),
		handDonations(from, to),
		itemPayments(from, to),
		botDonations(from, to),
		sponsorInvoices(from, to),
	]);
	return parts.flat().filter((b) => b.cents !== 0);
}

export interface RaisedTotal {
	/** USD cents by source, every source listed. */
	bySource: { cents: number; source: RaisedSource }[];
	/** USD cents, all sources. */
	cents: number;
	/** Money in currencies with no stored rate, not counted (cents per currency). */
	unconverted: { amountCents: number; currency: string }[];
}

/** Adds the buckets up in USD at the rate of each bucket's day. */
export function sumRaised(
	buckets: PaymentBucket[],
	book: RateBook
): RaisedTotal {
	const bySource = new Map<RaisedSource, number>(
		RAISED_SOURCES.map((s) => [s, 0])
	);
	const unconverted = new Map<string, number>();
	for (const b of buckets) {
		const usd = toUsdCents(book, b.cents, b.currency, b.day);
		if (usd === null) {
			unconverted.set(b.currency, (unconverted.get(b.currency) ?? 0) + b.cents);
		} else {
			bySource.set(b.source, (bySource.get(b.source) ?? 0) + usd);
		}
	}
	const list = RAISED_SOURCES.map((source) => ({
		cents: Math.max(0, bySource.get(source) ?? 0),
		source,
	}));
	return {
		bySource: list,
		cents: list.reduce((sum, s) => sum + s.cents, 0),
		unconverted: [...unconverted]
			.filter(([, cents]) => cents > 0)
			.map(([currency, amountCents]) => ({ amountCents, currency }))
			.sort((a, b) => a.currency.localeCompare(b.currency)),
	};
}

/**
 * Stores the exchange rates this month's payments need (the cost card counts
 * them at the rate of their day). Fetches nothing while every payment is in
 * US dollars or the rates are already stored.
 */
export async function ensureMonthRates(now = new Date()) {
	const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
	const buckets = await paymentsBetween(from, now);
	return ensureRates(
		buckets.map((b) => b.currency),
		// A few days early: a payment on the 1st after a weekend uses Friday's rate.
		new Date(from.getTime() - 4 * 86_400_000),
		now
	);
}
