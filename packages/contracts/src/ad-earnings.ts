// What ads and sponsors bring in (titantf/titan#953), for the staff page
// /admin/commerce/ad-earnings: shown, opened and earned per UTC day, source
// and place. `null` always means "not known" and is never sent as 0.
import { z } from "zod";

import { SPONSOR_LINE_STATES } from "./sponsor-lines";

/**
 * - `slot`:    an ad of a network, on a page or in the in-game ad window.
 * - `line`:    a sponsor's line in the game chat (#99).
 * - `message`: a sponsor's line on the website's chat page (#99).
 * - `server`:  a sponsored server, paid by invoice (#672).
 */
export const AD_SOURCES = ["slot", "line", "message", "server"] as const;
export type AdSource = (typeof AD_SOURCES)[number];

/**
 * Who knows a number: we count it ourselves (`counted`), the network reports
 * it and staff type it in (`reported`), nobody can count it (`uncounted`), or
 * the source has no such number (`none`).
 */
export type AdNumberOrigin = "counted" | "none" | "reported" | "uncounted";
export const AD_NUMBERS: Record<
	AdSource,
	{ opened: AdNumberOrigin; shown: AdNumberOrigin }
> = {
	// The game chat prints the address as text: nobody can see who opens it.
	line: { opened: "uncounted", shown: "counted" },
	message: { opened: "counted", shown: "counted" },
	server: { opened: "none", shown: "none" },
	slot: { opened: "reported", shown: "reported" },
};

/** What a player did with an ad we count ourselves. */
export const AD_COUNT_KINDS = ["shown", "opened"] as const;
export type AdCountKind = (typeof AD_COUNT_KINDS)[number];

/** Places that are not one game server. `game`: all game servers together. */
export const AD_PLACES = ["web", "launcher", "game"] as const;
export type AdPlace = (typeof AD_PLACES)[number];

const SERVER_ID = /^[a-f0-9]{24}$/;
const isAdPlace = (place: string): place is AdPlace =>
	(AD_PLACES as readonly string[]).includes(place);

/** A sponsored server's money comes from its invoices, so nobody types it. */
export const AD_FIGURE_SOURCES = ["slot", "line", "message"] as const;
export type AdFigureSource = (typeof AD_FIGURE_SOURCES)[number];

/** Where a source can run: the chat page's line is only on the website. */
export function adPlaceFits(source: AdFigureSource, place: string): boolean {
	if (source === "slot") {
		return isAdPlace(place) || SERVER_ID.test(place);
	}
	return source === "message"
		? place === "web"
		: place === "game" || SERVER_ID.test(place);
}

export const AD_EARNINGS_DAYS = [7, 30, 90] as const;
export type AdEarningsDays = (typeof AD_EARNINGS_DAYS)[number];

/** `GET /api/admin/ad-earnings?days=` */
export const adEarningsQuerySchema = z.object({
	days: z.coerce
		.number()
		.refine(
			(days) => (AD_EARNINGS_DAYS as readonly number[]).includes(days),
			"Use 7, 30 or 90 days"
		)
		.default(AD_EARNINGS_DAYS[0]),
});

export const AD_CURRENCIES = ["USD", "EUR", "GBP", "SGD"] as const;
export type AdCurrency = (typeof AD_CURRENCIES)[number];

export const AD_FIGURE_LIMITS = {
	cents: 100_000_000,
	count: 1_000_000_000,
	payer: 60,
} as const;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** A real UTC day written `YYYY-MM-DD` (no 31 February). */
export function isAdDay(value: string): boolean {
	const at = DAY.test(value) ? new Date(`${value}T00:00:00Z`) : null;
	return (
		at !== null &&
		!Number.isNaN(at.getTime()) &&
		at.toISOString().slice(0, 10) === value
	);
}

const count = z.number().int().min(0).max(AD_FIGURE_LIMITS.count).nullable();

/**
 * One day of one network or sponsor, as staff read it in its report. The same
 * day, source, place and payer again replaces the figure. An empty number is
 * `null`; 0 is only for a report that says 0.
 */
export const adFigureInputSchema = z
	.object({
		/** Money in the smallest unit of `currency`. */
		cents: z.number().int().min(0).max(AD_FIGURE_LIMITS.cents).nullable(),
		currency: z.enum(AD_CURRENCIES),
		day: z.string().refine(isAdDay, "Use a day such as 2026-12-24"),
		opened: count,
		/** The network's or the sponsor's name. */
		payer: z.string().trim().min(1).max(AD_FIGURE_LIMITS.payer),
		/** One of AD_PLACES or a game server's id. */
		place: z.string().max(24),
		shown: count,
		source: z.enum(AD_FIGURE_SOURCES),
	})
	.superRefine((figure, ctx) => {
		if (!adPlaceFits(figure.source, figure.place)) {
			ctx.addIssue({
				code: "custom",
				message: "This source does not run there",
				path: ["place"],
			});
		}
		if (figure.source === "slot") {
			if (
				figure.cents === null &&
				figure.shown === null &&
				figure.opened === null
			) {
				ctx.addIssue({
					code: "custom",
					message: "Fill in at least one number",
					path: ["cents"],
				});
			}
			return;
		}
		if (figure.cents === null) {
			ctx.addIssue({
				code: "custom",
				message: "Fill in what was earned",
				path: ["cents"],
			});
		}
		if (figure.shown !== null || figure.opened !== null) {
			ctx.addIssue({
				code: "custom",
				message: "We count this ourselves",
				path: ["shown"],
			});
		}
	});
export type AdFigureInput = z.infer<typeof adFigureInputSchema>;

/** A figure staff typed in. */
export const adFigureSchema = z.object({
	cents: z.number().nullable(),
	currency: z.string(),
	day: z.string(),
	id: z.string(),
	opened: z.number().nullable(),
	payer: z.string(),
	place: z.string(),
	shown: z.number().nullable(),
	source: z.enum(AD_FIGURE_SOURCES),
});
export type AdFigure = z.infer<typeof adFigureSchema>;

export const adMoneySchema = z.object({
	cents: z.number(),
	currency: z.string(),
});
export type AdMoney = z.infer<typeof adMoneySchema>;

export const adEarningsRowSchema = z.object({
	/** The UTC day, `YYYY-MM-DD`. */
	day: z.string(),
	/** One entry a currency; null when nobody recorded it. */
	earned: z.array(adMoneySchema).nullable(),
	opened: z.number().nullable(),
	/** The network of an ad slot; null for the other sources. */
	payer: z.string().nullable(),
	place: z.string(),
	shown: z.number().nullable(),
	source: z.enum(AD_SOURCES),
});
export type AdEarningsRow = z.infer<typeof adEarningsRowSchema>;

/** An approved sponsor line that ran in the period, with its own counts. */
export const adBookingSchema = z.object({
	/** The first moment after the booking (ISO, UTC). */
	endsAt: z.string(),
	id: z.string(),
	/** What was agreed, as staff wrote it: text, so it is in no total. */
	price: z.string(),
	/** Null where it was not booked, or while no count exists. */
	shown: z.object({
		game: z.number().nullable(),
		site: z.number().nullable(),
	}),
	siteOpened: z.number().nullable(),
	sponsor: z.string(),
	startsAt: z.string(),
	state: z.enum(SPONSOR_LINE_STATES),
});
export type AdBooking = z.infer<typeof adBookingSchema>;

/** `GET /api/admin/ad-earnings` */
export const adEarningsSchema = z.object({
	bookings: z.array(adBookingSchema),
	/** The first day with a count of our own, null before there is one. */
	countedSince: z.string().nullable(),
	/** What staff typed in for these days, newest day first. */
	figures: z.array(adFigureSchema),
	from: z.string(),
	/** The name of every place in `rows` and `figures`. */
	places: z.array(z.object({ id: z.string(), name: z.string() })),
	/** Newest day first. A day without any record has no row. */
	rows: z.array(adEarningsRowSchema),
	to: z.string(),
});
export type AdEarnings = z.infer<typeof adEarningsSchema>;

/** `POST /api/chat/sponsor/count` */
export const sponsorCountSchema = z.object({
	id: z.string().regex(SERVER_ID, "Invalid id"),
	kind: z.enum(AD_COUNT_KINDS),
});
export type SponsorCount = z.infer<typeof sponsorCountSchema>;
