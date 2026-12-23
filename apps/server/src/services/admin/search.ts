// The staff console's one search (#1126, GET /api/admin/search): one query
// over players, their orders, items, game servers, support tickets, reports,
// bug reports, ban appeals, ban reviews and invoices. The player lookup is the
// staff player search (names, every SteamID format, Steam profile links), and
// its players also find their own tickets, reviews and orders. Each group runs
// only for a role that may open its pages, so a moderator never gets an
// admin's results.
import { hasRole, type Role } from "@hype/auth/role-rank";
import { REPORTS_PATH } from "@hype/contracts/admin-reports";
import {
	ADMIN_SEARCH_GROUP_LIMIT,
	ADMIN_SEARCH_KINDS,
	ADMIN_SEARCH_TITLES,
	type AdminSearchHit,
	type AdminSearchKind,
	type AdminSearchResult,
	adminServerAnchor,
	recordNumberOf,
} from "@hype/contracts/admin-search";
import { BAN_APPEAL_STATUS_TEXT } from "@hype/contracts/ban-appeal";
import { BUG_REPORTS_PATH } from "@hype/contracts/bug-reports";
import { cleanServerName } from "@hype/contracts/server-name";
import {
	BanAppealModel,
	BanReviewModel,
	cleanItemName,
	GameServerModel,
	itemSearchFilter,
	mongoose,
	StartupInvoiceModel,
	StoreItemModel,
	TICKET_STATUS_LABELS,
	type TicketStatus,
} from "@hype/db";
import { escapeRegex } from "@hype/db/lib/text";

import { SEARCH_MAX_TIME_MS } from "../core/text-search";
import { serverRegion } from "../servers/format";
import { liveRows } from "../servers/live-state/read";
import { adminAppealHref } from "../support/ban-appeal-store";
import { CASE_STORES, REAL_TICKET } from "../support/cases";
import { searchUsers, type UserRow } from "./users";

type ObjectId = mongoose.Types.ObjectId;

/** The lowest role that sees each group (the role its pages need). */
export const ADMIN_SEARCH_ROLES: Record<AdminSearchKind, Role> = {
	appeals: "mod",
	invoices: "root",
	issues: "mod",
	items: "admin",
	orders: "admin",
	players: "mod",
	reports: "mod",
	reviews: "mod",
	servers: "admin",
	tickets: "mod",
};

const LIMIT = ADMIN_SEARCH_GROUP_LIMIT;
const playerHref = (id: string) => `/admin/users/${id}`;

/** A case-insensitive "contains" on a short free-text field. */
const contains = (q: string) => ({ $options: "i", $regex: escapeRegex(q) });

async function findPlayers(q: string): Promise<UserRow[]> {
	const { items } = await searchUsers({ limit: LIMIT, page: 1, q });
	return items;
}

const playerHits = (players: UserRow[]): AdminSearchHit[] =>
	players.map((p) => ({
		href: playerHref(p.id),
		id: p.id,
		...(p.avatar ? { image: p.avatar } : {}),
		sub: p.banned ? `${p.steamId} · banned` : p.steamId,
		title: p.name || p.steamId,
	}));

const orderHits = (players: UserRow[]): AdminSearchHit[] =>
	players.map((p) => ({
		href: `/admin/commerce/orders/${p.id}`,
		id: `orders-${p.id}`,
		...(p.avatar ? { image: p.avatar } : {}),
		sub: "Store orders, deliveries and refunds",
		title: `Orders of ${p.name || p.steamId}`,
	}));

async function searchItems(q: string): Promise<AdminSearchHit[]> {
	const items = await StoreItemModel.find(itemSearchFilter(q))
		.select({ image: 1, name: 1, quality: 1, type: 1 })
		.limit(LIMIT)
		.maxTimeMS(SEARCH_MAX_TIME_MS)
		.lean();
	return items.map((item) => ({
		href: `/admin/items/${String(item._id)}`,
		id: String(item._id),
		...(item.image ? { image: `/assets/${item.image}` } : {}),
		sub: [item.quality, item.type].filter(Boolean).join(" · "),
		title: cleanItemName(item.name),
	}));
}

/** Every registered server (on or off), matched on its address, alias, host or live name. */
async function searchServers(q: string): Promise<AdminSearchHit[]> {
	const servers = await GameServerModel.find({})
		.select({
			address: 1,
			alias: 1,
			countryId: 1,
			enabled: 1,
			host: 1,
			nodeId: 1,
			region: 1,
		})
		.lean();
	const pings = await liveRows(
		new Date(),
		servers.map((s) => s._id)
	);
	const names = new Map(pings.map((p) => [String(p.serverId), p.hostname]));
	const needle = q.toLowerCase();
	return servers
		.map((s) => ({ name: cleanServerName(names.get(String(s._id)) ?? ""), s }))
		.filter(({ name, s }) =>
			[name, s.address, s.alias, s.host, s.nodeId, serverRegion(s), s.countryId]
				.join("\n")
				.toLowerCase()
				.includes(needle)
		)
		.slice(0, LIMIT)
		.map(({ name, s }) => ({
			href: `/admin/servers#${adminServerAnchor(String(s._id))}`,
			id: String(s._id),
			sub: [s.address, serverRegion(s), s.enabled ? null : "hidden"]
				.filter(Boolean)
				.join(" · "),
			title: name || s.alias || s.address,
		}));
}

/**
 * Records with a number, a subject and a conversation: player and content
 * reports, bug reports and support tickets, each from their own collection
 * (#1629). The old ticket copies of records that moved out are not found.
 */
const CASE_SLICES = {
	issues: { href: `${BUG_REPORTS_PATH}/`, store: CASE_STORES.bug, where: {} },
	reports: { href: `${REPORTS_PATH}/`, store: CASE_STORES.report, where: {} },
	tickets: {
		href: "/admin/support/tickets/",
		store: CASE_STORES.ticket,
		where: REAL_TICKET,
	},
};

const ticketStatus = (status: number): string =>
	TICKET_STATUS_LABELS[status as TicketStatus] ?? "Ticket";

/** Tickets, reports or bugs by number, by subject, or of the players found. */
async function searchCases(
	slice: keyof typeof CASE_SLICES,
	q: string,
	userIds: ObjectId[]
): Promise<AdminSearchHit[]> {
	const { href, store, where } = CASE_SLICES[slice];
	const n = recordNumberOf(q);
	const numbers: Record<string, number>[] = [];
	if (n !== null) {
		numbers.push({ number: n });
		if (slice === "issues") {
			numbers.push({ "github.issue": n });
		}
	}
	const rows = await store.records
		.find({
			...where,
			$or: [
				...numbers,
				{ subject: contains(q) },
				...(userIds.length > 0 ? [{ userId: { $in: userIds } }] : []),
			],
		})
		.sort({ number: -1 })
		.select({
			category: 1,
			"github.issue": 1,
			number: 1,
			status: 1,
			subject: 1,
		})
		.limit(LIMIT)
		.maxTimeMS(SEARCH_MAX_TIME_MS)
		.lean();
	return rows.map((t) => ({
		href: `${href}${t.number}`,
		id: String(t._id),
		sub: [
			`#${t.number}`,
			t.github?.issue ? `GitHub #${t.github.issue}` : null,
			slice === "tickets" ? null : t.category,
			ticketStatus(t.status),
		]
			.filter(Boolean)
			.join(" · "),
		title: t.subject,
	}));
}

/** Ban appeals by number, by the name at the time, or of the players found. */
async function searchAppeals(
	q: string,
	userIds: ObjectId[]
): Promise<AdminSearchHit[]> {
	const n = recordNumberOf(q);
	const appeals = await BanAppealModel.find({
		$or: [
			{ playerName: contains(q) },
			...(n === null ? [] : [{ number: n }]),
			...(userIds.length > 0 ? [{ userId: { $in: userIds } }] : []),
		],
	})
		.sort({ createdAt: -1 })
		.select({ number: 1, playerName: 1, status: 1, steamId: 1 })
		.limit(LIMIT)
		.maxTimeMS(SEARCH_MAX_TIME_MS)
		.lean();
	return appeals.map((a) => ({
		href: adminAppealHref(a.number),
		id: String(a._id),
		sub: `#${a.number} · ${BAN_APPEAL_STATUS_TEXT[a.status]}`,
		title: a.playerName || a.steamId || "Ban appeal",
	}));
}

/** Ban reviews of the players found, by name at the time, or an appeal number. */
async function searchReviews(
	q: string,
	userIds: ObjectId[]
): Promise<AdminSearchHit[]> {
	const n = recordNumberOf(q);
	const reviews = await BanReviewModel.find({
		$or: [
			{ playerName: contains(q) },
			...(n === null ? [] : [{ ticketNumber: n }]),
			...(userIds.length > 0 ? [{ userId: { $in: userIds } }] : []),
		],
	})
		.sort({ openedAt: -1 })
		.select({ banReason: 1, kind: 1, playerName: 1, status: 1, steamId: 1 })
		.limit(LIMIT)
		.maxTimeMS(SEARCH_MAX_TIME_MS)
		.lean();
	return reviews.map((r) => ({
		href: `/admin/ban-reviews/${String(r._id)}`,
		id: String(r._id),
		sub: [r.status === "open" ? "Open" : "Closed", r.kind, r.banReason]
			.filter(Boolean)
			.join(" · "),
		title: r.playerName || r.steamId || "Ban review",
	}));
}

/** Invoices by number, or of the players found. */
async function searchInvoices(
	q: string,
	userIds: ObjectId[]
): Promise<AdminSearchHit[]> {
	const n = recordNumberOf(q);
	if (n === null && userIds.length === 0) {
		return [];
	}
	const invoices = await StartupInvoiceModel.find({
		$or: [
			...(n === null ? [] : [{ number: n }]),
			...(userIds.length > 0 ? [{ userId: { $in: userIds } }] : []),
		],
	})
		.sort({ number: -1 })
		.select({ description: 1, number: 1, status: 1 })
		.limit(LIMIT)
		.maxTimeMS(SEARCH_MAX_TIME_MS)
		.lean();
	return invoices.map((i) => ({
		href: `/admin/support/invoices/${i.number}`,
		id: String(i._id),
		sub: `#${i.number} · ${i.status.replaceAll("_", " ")}`,
		title: i.description,
	}));
}

/**
 * Runs every group the role may see. A group that fails or runs out of
 * time comes back empty; the others still show.
 */
export async function adminSearch(
	q: string,
	role: string | null | undefined
): Promise<AdminSearchResult> {
	const may = (kind: AdminSearchKind) =>
		hasRole(role, ADMIN_SEARCH_ROLES[kind]);
	const players = may("players") ? await findPlayers(q).catch(() => []) : [];
	const userIds = players.map((p) => new mongoose.Types.ObjectId(p.id));
	const runs: Record<AdminSearchKind, () => Promise<AdminSearchHit[]>> = {
		appeals: () => searchAppeals(q, userIds),
		invoices: () => searchInvoices(q, userIds),
		issues: () => searchCases("issues", q, userIds),
		items: () => searchItems(q),
		orders: async () => orderHits(players),
		players: async () => playerHits(players),
		reports: () => searchCases("reports", q, userIds),
		reviews: () => searchReviews(q, userIds),
		servers: () => searchServers(q),
		tickets: () => searchCases("tickets", q, userIds),
	};
	const kinds = ADMIN_SEARCH_KINDS.filter(may);
	const settled = await Promise.allSettled(kinds.map((kind) => runs[kind]()));
	return {
		groups: kinds.flatMap((kind, i) => {
			const result = settled[i];
			const items = result?.status === "fulfilled" ? result.value : [];
			return items.length > 0
				? [{ items, kind, title: ADMIN_SEARCH_TITLES[kind] }]
				: [];
		}),
		q,
	};
}
