// Staff list and detail of creator sponsorships (/admin/sponsorships, #1363):
// the sponsorship requests with their own filters (sponsor, server, amount,
// period, status), newest first in cursor pages. Their tickets stay the
// conversation and are out of the Support tickets queues
// (../categories.ts SECTION_CATEGORIES).
import { hasRole } from "@hype/auth";
import {
	SPONSORSHIP_PERIOD_RE,
	type SponsorshipAmountFilter,
	type SponsorshipDetail,
	type SponsorshipRow,
	type SponsorshipStatusFilter,
} from "@hype/contracts/admin-sponsorships";
import type { SponsorshipStatus } from "@hype/contracts/creator-limits";
import {
	SponsorshipRequestModel,
	StartupOrderModel,
	SupportTicketModel,
	UserModel,
} from "@hype/db";
import { cursorFilter, cursorPage } from "@hype/db/lib/pagination";
import { escapeRegex } from "@hype/db/lib/text";

import { searchWords } from "../../core/list-search";
import { peopleOfRows } from "../../core/list-search-rows";
import { supportNotFound } from "../errors";
import type { ObjectIdType } from "../mongo";
import { loadPeople, personOrUnknown } from "../people";

type Filter = Record<string, unknown>;

export interface SponsorshipListQuery {
	amount: SponsorshipAmountFilter;
	cursor?: string;
	limit: number;
	/** `YYYY-MM`. */
	period?: string;
	server?: string;
	/** Name or SteamID of the sponsor. */
	sponsor?: string;
	status: SponsorshipStatusFilter;
}

/** Legacy rows have no status and read as pending. */
export const readStatus = (status: unknown): SponsorshipStatus =>
	status === "approved" || status === "rejected" ? status : "pending";

/** `[start, end)` of a `YYYY-MM` month in UTC, or null when it is not one. */
export function periodRange(period: string): { end: Date; start: Date } | null {
	if (!SPONSORSHIP_PERIOD_RE.test(period)) {
		return null;
	}
	const [year, month] = period.split("-").map(Number) as [number, number];
	return {
		end: new Date(Date.UTC(year, month, 1)),
		start: new Date(Date.UTC(year, month - 1, 1)),
	};
}

/** `YYYY-MM` (UTC) of a date. */
export const periodOf = (date: Date) => date.toISOString().slice(0, 7);

/**
 * Mongo filter of the list's own filters, except the sponsor (a lookup of
 * players, see `listSponsorships`). Pure, so the rules are tested alone.
 */
export function sponsorshipFilter(
	query: Pick<SponsorshipListQuery, "amount" | "period" | "server" | "status">
): Filter {
	const and: Filter[] = [];
	if (query.status === "pending") {
		and.push({ status: { $in: ["pending", null] } });
	} else if (query.status !== "all") {
		and.push({ status: query.status });
	}
	if (query.amount === "paid") {
		and.push({ rewardGems: { $ne: null } });
	} else if (query.amount === "unpaid") {
		and.push({ rewardGems: null });
	}
	const range = query.period ? periodRange(query.period) : null;
	if (range) {
		and.push({ createdAt: { $gte: range.start, $lt: range.end } });
	}
	const server = query.server?.trim();
	if (server) {
		and.push({ server: { $options: "i", $regex: escapeRegex(server) } });
	}
	if (and.length === 0) {
		return {};
	}
	return and.length === 1 ? (and[0] as Filter) : { $and: and };
}

export interface RequestDoc {
	_id: ObjectIdType;
	addedBy?: ObjectIdType | null;
	approvedAt?: Date | null;
	approvedBy?: ObjectIdType | null;
	createdAt?: Date | null;
	description?: string | null;
	link?: string | null;
	rewardGems?: number | null;
	server?: string | null;
	status?: string | null;
	steamId?: string | null;
	ticketId: ObjectIdType;
	userId: ObjectIdType;
	youtubeHandle?: string | null;
}

interface TicketDoc {
	_id: ObjectIdType;
	number: number;
	status: number;
}

async function namesOf(ids: (ObjectIdType | null | undefined)[]) {
	const wanted = [...new Set(ids.filter(Boolean).map(String))];
	if (wanted.length === 0) {
		return new Map<string, string>();
	}
	const users = await UserModel.find({ _id: { $in: wanted } }, { name: 1 })
		.lean<{ _id: ObjectIdType; name?: string }[]>()
		.exec();
	return new Map(users.map((u) => [String(u._id), u.name ?? "Unknown"]));
}

function staffRef(
	id: ObjectIdType | null | undefined,
	names: Map<string, string>
): { id: string; name: string } | null {
	if (!id) {
		return null;
	}
	return { id: String(id), name: names.get(String(id)) ?? "Unknown" };
}

/** Rows of request docs: sponsor card, approver name, ticket number. */
export async function toRows(
	docs: RequestDoc[]
): Promise<{ rows: SponsorshipRow[]; tickets: Map<string, TicketDoc> }> {
	const [people, names, tickets] = await Promise.all([
		loadPeople(docs.map((d) => d.userId)),
		namesOf(docs.map((d) => d.approvedBy)),
		SupportTicketModel.find(
			{ _id: { $in: docs.map((d) => d.ticketId) } },
			{ number: 1, status: 1 }
		)
			.lean<TicketDoc[]>()
			.exec(),
	]);
	const byId = new Map(tickets.map((t) => [String(t._id), t]));
	const rows = docs.map((d): SponsorshipRow => {
		const sponsor = personOrUnknown(people, d.userId);
		const createdAt = d.createdAt ?? d._id.getTimestamp();
		return {
			approvedAt: d.approvedAt ? d.approvedAt.toISOString() : null,
			approvedBy: staffRef(d.approvedBy, names),
			createdAt: createdAt.toISOString(),
			id: String(d._id),
			link: d.link ?? "",
			period: periodOf(createdAt),
			rewardGems: typeof d.rewardGems === "number" ? d.rewardGems : null,
			server: d.server ?? "",
			sponsor: {
				avatar: sponsor.avatar || null,
				id: sponsor.id,
				name: sponsor.name,
				steamId: d.steamId || sponsor.steamId,
			},
			status: readStatus(d.status),
			ticketNumber: byId.get(String(d.ticketId))?.number ?? null,
			youtubeHandle: d.youtubeHandle ?? "",
		};
	});
	return { rows, tickets: byId };
}

/** GET /api/admin/sponsorships: newest first, cursor pages. */
export async function listSponsorships(query: SponsorshipListQuery) {
	const and: Filter[] = [sponsorshipFilter(query)];
	const words = searchWords(query.sponsor);
	if (words.length > 0) {
		const perWord = await peopleOfRows(
			words,
			SponsorshipRequestModel,
			"userId",
			{},
			"userId"
		);
		for (const ids of perWord) {
			and.push({ userId: { $in: ids } });
		}
	}
	and.push(cursorFilter(query.cursor, "createdAt", -1));
	const docs = await SponsorshipRequestModel.find({ $and: and })
		.sort({ createdAt: -1, _id: -1 })
		.limit(query.limit + 1)
		.lean<RequestDoc[]>()
		.exec();
	const page = cursorPage(docs, query.limit, (d) => ({
		id: d._id,
		v: d.createdAt ?? d._id.getTimestamp(),
	}));
	const { rows } = await toRows(page.items);
	return { items: rows, nextCursor: page.nextCursor };
}

const ORDER_LIST_MAX = 20;

/** GET /api/admin/sponsorships/:id. Sponsored servers only for the owner. */
export async function getSponsorship(
	id: string,
	viewerRole: string | null | undefined
): Promise<SponsorshipDetail> {
	const doc = await SponsorshipRequestModel.findById(id)
		.lean<RequestDoc>()
		.exec();
	if (!doc) {
		throw supportNotFound("This sponsorship does not exist.");
	}
	const [{ rows, tickets }, names, orders] = await Promise.all([
		toRows([doc]),
		namesOf([doc.addedBy]),
		hasRole(viewerRole, "root")
			? StartupOrderModel.find(
					{ userId: doc.userId },
					{ gamemode: 1, hostname: 1, number: 1, region: 1, status: 1 }
				)
					.sort({ number: -1 })
					.limit(ORDER_LIST_MAX)
					.lean<
						{
							gamemode?: string;
							hostname?: string;
							number: number;
							region?: string;
							status: string;
						}[]
					>()
					.exec()
			: Promise.resolve([]),
	]);
	const row = rows[0] as SponsorshipRow;
	return {
		...row,
		addedBy: staffRef(doc.addedBy, names),
		description: doc.description ?? "",
		sponsoredServers: orders.map((o) => ({
			label: o.hostname || `${o.gamemode ?? "Server"} @ ${o.region ?? "?"}`,
			number: o.number,
			status: o.status,
		})),
		ticketStatus: tickets.get(String(doc.ticketId))?.status ?? null,
	};
}
