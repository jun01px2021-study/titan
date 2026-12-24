// What ads and sponsors bring in (titantf/titan#953), for the staff page
// /admin/commerce/ad-earnings. Only what is recorded: counts of sponsor lines
// (./counts.ts), figures staff copied from a network's report and paid
// invoices of sponsored servers. The price of a sponsor line is text, so it
// is listed with its booking and never added up.
import {
	AD_PLACES,
	type AdBooking,
	type AdEarnings,
	type AdFigure,
	type AdFigureInput,
	type AdFigureSource,
	type AdPlace,
} from "@hype/contracts/ad-earnings";
import {
	type SponsorLineStatus,
	type SponsorSurface,
	sponsorLineState,
} from "@hype/contracts/sponsor-lines";
import {
	AdDayModel,
	AdFigureModel,
	GameServerModel,
	type mongoose,
	SponsoredServerModel,
	SponsorLineModel,
	StartupInvoiceModel,
	StartupOrderModel,
} from "@hype/db";

import { badRequest, notFound } from "../../lib/errors";
import { logStaffAction, type StaffActor } from "../admin/logs";
import { dayOf } from "../commerce/fx-rates";
import { paidSponsorInvoices } from "../commerce/raised";
import { publicServerName } from "../servers/costs";
import { serverLabel } from "../servers/live";
import { liveHostnames } from "../servers/live-names";
import { retryOnDuplicate } from "../workshop/social-tx";
import {
	type CountBucket,
	earningsRows,
	type InvoiceBucket,
} from "./earnings-rows";

type Id = mongoose.Types.ObjectId;

const DAY_MS = 86_400_000;
/** Far more than a period will ever have; keeps every read bounded. */
const MAX_FIGURES = 5000;
const MAX_BOOKINGS = 200;

const PLACE_NAMES: Record<AdPlace, string> = {
	game: "All game servers",
	launcher: "Launcher",
	web: "Website",
};
const isPlace = (place: string): place is AdPlace =>
	(AD_PLACES as readonly string[]).includes(place);

interface FigureDoc {
	_id: Id;
	cents: number | null;
	currency: string;
	day: string;
	opened: number | null;
	payer: string;
	place: string;
	shown: number | null;
	source: AdFigureSource;
}

const toFigure = (doc: FigureDoc): AdFigure => ({
	cents: doc.cents ?? null,
	currency: doc.currency,
	day: doc.day,
	id: String(doc._id),
	opened: doc.opened ?? null,
	payer: doc.payer,
	place: doc.place,
	shown: doc.shown ?? null,
	source: doc.source,
});

interface LineCount {
	game: number | null;
	opened: number;
	site: number | null;
}

/** The counts of the period: a day and place for the rows, a line for the bookings. */
async function readCounts(from: string, to: string) {
	const buckets = await AdDayModel.aggregate<{
		_id: {
			day: string;
			lineId: Id;
			place: string;
			source: CountBucket["source"];
		};
		opened: number;
		shown: number;
	}>([
		{ $match: { day: { $gte: from, $lte: to } } },
		{
			$group: {
				_id: {
					day: "$day",
					lineId: "$lineId",
					place: "$place",
					source: "$source",
				},
				opened: { $sum: "$opened" },
				shown: { $sum: "$shown" },
			},
		},
	]);
	const byLine = new Map<string, LineCount>();
	for (const { _id, opened, shown } of buckets) {
		const id = String(_id.lineId);
		const line = byLine.get(id) ?? { game: null, opened: 0, site: null };
		if (_id.source === "line") {
			line.game = (line.game ?? 0) + shown;
		} else {
			line.site = (line.site ?? 0) + shown;
			line.opened += opened;
		}
		byLine.set(id, line);
	}
	const counts = buckets.map(
		({ _id, opened, shown }): CountBucket => ({
			day: _id.day,
			opened,
			place: _id.place,
			shown,
			source: _id.source,
		})
	);
	return { byLine, counts };
}

/** Paid invoices by day and server, and the name of an order with no server. */
async function readInvoices(from: Date, to: Date) {
	const paid = await StartupInvoiceModel.aggregate<{
		_id: { day: string; orderId: Id };
		cents: number;
	}>([
		{ $match: paidSponsorInvoices(from, to) },
		{
			$group: {
				_id: {
					day: {
						$dateToString: {
							date: "$paidAt",
							format: "%Y-%m-%d",
							timezone: "UTC",
						},
					},
					orderId: "$orderId",
				},
				cents: { $sum: "$priceCents" },
			},
		},
		{ $match: { cents: { $gt: 0 } } },
	]);
	const names = new Map<string, string>();
	if (paid.length === 0) {
		return { invoices: [] as InvoiceBucket[], names };
	}
	const orderIds = [...new Set(paid.map((p) => String(p._id.orderId)))];
	const [servers, orders] = await Promise.all([
		SponsoredServerModel.find(
			{ orderId: { $in: orderIds } },
			{ gameServerId: 1, orderId: 1 }
		).lean<{ gameServerId: Id; orderId: Id }[]>(),
		StartupOrderModel.find({ _id: { $in: orderIds } }, { number: 1 }).lean<
			{ _id: Id; number: number }[]
		>(),
	]);
	const serverOf = new Map(
		servers.map((s) => [String(s.orderId), String(s.gameServerId)])
	);
	const numberOf = new Map(orders.map((o) => [String(o._id), o.number]));
	const placeOf = (orderId: string) => {
		const server = serverOf.get(orderId);
		if (server) {
			return server;
		}
		const number = numberOf.get(orderId);
		const place = `order-${number ?? orderId}`;
		names.set(
			place,
			number === undefined
				? "Removed order"
				: `Order #${number} (no server linked)`
		);
		return place;
	};
	const invoices = paid.map(
		({ _id, cents }): InvoiceBucket => ({
			cents,
			day: _id.day,
			place: placeOf(String(_id.orderId)),
		})
	);
	return { invoices, names };
}

/** Approved lines of the period, and any other line that was shown in it. */
async function readBookings(
	from: Date,
	end: Date,
	byLine: Map<string, LineCount>,
	now: Date
): Promise<AdBooking[]> {
	const docs = await SponsorLineModel.find(
		{
			$or: [
				{
					approvedAt: { $ne: null },
					endsAt: { $gt: from },
					startsAt: { $lt: end },
				},
				{ _id: { $in: [...byLine.keys()] } },
			],
		},
		{ endsAt: 1, price: 1, sponsor: 1, startsAt: 1, status: 1, surfaces: 1 }
	)
		.sort({ startsAt: -1, _id: -1 })
		.limit(MAX_BOOKINGS)
		.lean<
			{
				_id: Id;
				endsAt: Date;
				price: string;
				sponsor: string;
				startsAt: Date;
				status: SponsorLineStatus;
				surfaces: SponsorSurface[];
			}[]
		>();
	return docs.map((doc) => {
		const count = byLine.get(String(doc._id));
		return {
			endsAt: doc.endsAt.toISOString(),
			id: String(doc._id),
			price: doc.price,
			shown: { game: count?.game ?? null, site: count?.site ?? null },
			siteOpened: count && count.site !== null ? count.opened : null,
			sponsor: doc.sponsor,
			startsAt: doc.startsAt.toISOString(),
			state: sponsorLineState(doc, now),
		};
	});
}

/** Names of game servers by id. A server that is gone keeps its numbers. */
async function serverNames(ids: string[]): Promise<Map<string, string>> {
	if (ids.length === 0) {
		return new Map();
	}
	const [servers, hostnames] = await Promise.all([
		GameServerModel.find({ _id: { $in: ids } }, { alias: 1, legacyId: 1 }).lean<
			{ _id: Id; alias?: string; legacyId?: number }[]
		>(),
		liveHostnames(),
	]);
	const names = new Map(ids.map((id) => [id, "Removed server"]));
	for (const server of servers) {
		const id = String(server._id);
		const name = publicServerName(server.alias, hostnames.get(id));
		names.set(id, `#${serverLabel(server)} ${name}`);
	}
	return names;
}

/** Everything recorded for the last `days` UTC days, today included. */
export async function adEarnings(
	days: number,
	now = new Date()
): Promise<AdEarnings> {
	const to = dayOf(now);
	const start = new Date(Date.parse(to) - (days - 1) * DAY_MS);
	const end = new Date(Date.parse(to) + DAY_MS);
	const from = dayOf(start);
	const [counted, figureDocs, paid, first] = await Promise.all([
		readCounts(from, to),
		AdFigureModel.find({ day: { $gte: from, $lte: to } })
			.sort({ day: -1, payerKey: 1, place: 1, source: 1 })
			.limit(MAX_FIGURES)
			.lean<FigureDoc[]>(),
		readInvoices(start, end),
		AdDayModel.findOne({}, { day: 1 }).sort({ day: 1 }).lean<{ day: string }>(),
	]);
	const figures = figureDocs.map(toFigure);
	const rows = earningsRows(counted.counts, figures, paid.invoices);
	const places = [...new Set(rows.map((row) => row.place))];
	const [bookings, servers] = await Promise.all([
		readBookings(start, end, counted.byLine, now),
		serverNames(places.filter((p) => !(isPlace(p) || paid.names.has(p)))),
	]);
	const nameOf = (place: string) =>
		isPlace(place)
			? PLACE_NAMES[place]
			: (paid.names.get(place) ?? servers.get(place) ?? "Removed server");
	return {
		bookings,
		countedSince: first?.day ?? null,
		figures,
		from,
		places: places.map((id) => ({ id, name: nameOf(id) })),
		rows,
		to,
	};
}

/** A figure for the staff log, so a replaced or removed one can be put back. */
function figureText(figure: Omit<AdFigure, "id">): string {
	const { cents, currency, opened, shown } = figure;
	const numbers = [
		cents === null
			? "earned not known"
			: `earned ${(cents / 100).toFixed(2)} ${currency}`,
		shown === null ? "" : `shown ${shown}`,
		opened === null ? "" : `opened ${opened}`,
	];
	return numbers.filter(Boolean).join(", ");
}

const figureName = (figure: Omit<AdFigure, "id">) =>
	`"${figure.payer}" ${figure.day} (${figure.source}, ${figure.place})`;

/** Write down one day of a network's or sponsor's report, or replace it. */
export async function saveAdFigure(
	actor: StaffActor,
	input: AdFigureInput,
	now = new Date()
): Promise<AdFigure> {
	if (input.day > dayOf(now)) {
		throw badRequest("This day has not come yet");
	}
	if (
		!(
			isPlace(input.place) ||
			(await GameServerModel.exists({ _id: input.place }))
		)
	) {
		throw notFound("Game server not found");
	}
	const { day, place, source, ...values } = input;
	const key = { day, payerKey: input.payer.toLowerCase(), place, source };
	const before = await AdFigureModel.findOne(key).lean<FigureDoc>();
	const doc = await retryOnDuplicate(() =>
		AdFigureModel.findOneAndUpdate(
			key,
			{ $set: { ...values, enteredById: actor.id } },
			{ returnDocument: "after", upsert: true }
		).lean<FigureDoc>()
	);
	if (!doc) {
		throw notFound("Figure not found");
	}
	const figure = toFigure(doc);
	const was = before ? ` (was: ${figureText(toFigure(before))})` : "";
	await logStaffAction(
		actor,
		`entered ad figure ${figureName(figure)}: ${figureText(figure)}${was}`
	);
	return figure;
}

/** Take out a figure that was typed in by mistake. */
export async function removeAdFigure(
	actor: StaffActor,
	id: string
): Promise<AdFigure> {
	const doc = await AdFigureModel.findByIdAndDelete(id).lean<FigureDoc>();
	if (!doc) {
		throw notFound("Figure not found");
	}
	const figure = toFigure(doc);
	await logStaffAction(
		actor,
		`removed ad figure ${figureName(figure)}: ${figureText(figure)}`
	);
	return figure;
}
