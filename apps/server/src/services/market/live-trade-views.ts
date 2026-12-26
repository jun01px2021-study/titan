// What a player sees of a live trade (#535): the table, their own inventory
// for the picker, what waits for them, and whom they can invite. Reads only:
// the page's own report (`beatAtTable`) moves a table on.
import {
	INVITE_TTL_MS,
	inviteLeft,
	isLive,
	SEATS,
} from "@hype/contracts/live-trade-rules";
import {
	type InviteCandidate,
	LIVE_TRADE_CANDIDATES,
	type LiveTrade,
	type LiveTradeCandidates,
	type LiveTradeInventory,
	type LiveTradeStatus,
	type TradeItem,
	type TradePlayer,
} from "@hype/contracts/live-trades";
import type { MarketItem } from "@hype/contracts/market";
import {
	InventoryItemModel,
	LiveTradeModel,
	ProfileModel,
	TradeOfferModel,
} from "@hype/db";
import { getBalances } from "@hype/db/lib/wallet";

import { runPromise } from "../../lib/effect/runtime";
import {
	COPY_FIELDS,
	copyViews,
	type StoredCopy,
} from "../inventory/item-copies";
import { blockedEitherWay } from "../social/block-checks";
import { mutualFriends } from "../social/follows";

import {
	asCopy,
	type Id,
	loadItemViews,
	type ObjectId,
	toObjectId,
	toUserSummary,
} from "./common";
import { marketPrices } from "./item-prices";
import { SILENT_MS } from "./live-trade-checks";
import { ONLINE_MS, partnerIdOf } from "./live-trade-invite";
import { loadTable, seatOf, type TableRow } from "./live-trade-store";
import { titanOfferAccess } from "./offer-rules";
import { tradeInventoryEffect } from "./trade-partner";
import { readReputations } from "./trade-reputation";
import { tradeRef } from "./trade-views";

/* --------------------------------- players -------------------------------- */

interface PlayerLean {
	avatar?: string;
	createdAt?: Date;
	legacyId?: number | string | null;
	name?: string;
	nameColor?: string;
	settings?: { tradeOffersTitan?: string };
	steamId: string;
	userId: ObjectId;
}

const PLAYER_FIELDS = {
	avatar: 1,
	createdAt: 1,
	legacyId: 1,
	name: 1,
	nameColor: 1,
	"settings.tradeOffersTitan": 1,
	steamId: 1,
	userId: 1,
} as const;

async function toPlayers(
	profiles: readonly PlayerLean[]
): Promise<Map<string, TradePlayer>> {
	const { players } = await readReputations(profiles.map((p) => p.steamId));
	return new Map(
		profiles.map((p) => [
			String(p.userId),
			{
				...toUserSummary(p),
				joinedAt: (p.createdAt ?? new Date(0)).toISOString(),
				tradesCompleted: players[p.steamId]?.trades ?? 0,
			},
		])
	);
}

const loadPlayers = async (userIds: readonly ObjectId[]) =>
	toPlayers(
		await ProfileModel.find({ userId: { $in: userIds } }, PLAYER_FIELDS).lean<
			PlayerLean[]
		>()
	);

/** A deleted account keeps its seat in the record without a name. */
const gonePlayer = (userId: ObjectId): TradePlayer => ({
	avatar: "",
	joinedAt: new Date(0).toISOString(),
	legacyId: null,
	name: "Unknown",
	nameColor: "",
	steamId: "",
	tradesCompleted: 0,
	userId: String(userId),
});

/* ---------------------------------- items --------------------------------- */

interface PlacedItem {
	inventoryItemId: string;
	item: MarketItem;
	/** The item inside, "" when the viewer sees a present. */
	itemId: string;
	lockReason?: string;
}

/** Adds what each item is worth. A present does not tell. */
async function valued(items: readonly PlacedItem[]): Promise<TradeItem[]> {
	const prices = await marketPrices(
		items.flatMap(({ itemId }) => (itemId ? [itemId] : []))
	);
	return items.map(({ inventoryItemId, item, itemId, lockReason }) => {
		const price = itemId ? prices.get(itemId) : undefined;
		const shop = itemId && item.price > 0 ? item.price : null;
		return {
			inventoryItemId,
			item,
			...(lockReason ? { lockReason } : {}),
			tradable: !lockReason,
			value: price?.cents ?? shop,
			valueSource: price?.source ?? (shop === null ? null : "shop"),
		};
	});
}

/**
 * Every item on the table, and what was taken off it while one of the two
 * still has it: a new owner's item is not theirs to see.
 */
async function tableItems(row: TableRow, viewerId: Id): Promise<TradeItem[]> {
	const { events, sides } = row.state;
	const down = new Set(SEATS.flatMap((seat) => sides[seat].items));
	const ids = new Set([
		...down,
		...events.flatMap((e) => ("itemId" in e ? [e.itemId] : [])),
	]);
	if (ids.size === 0) {
		return [];
	}
	const found = await InventoryItemModel.find(
		{ _id: { $in: [...ids] } },
		COPY_FIELDS
	).lean<(StoredCopy & { _id: ObjectId })[]>();
	const players = new Set([String(row.redId), String(row.bluId)]);
	const rows = found.filter(
		(r) => down.has(String(r._id)) || players.has(String(r.userId))
	);
	const [views, copies] = await Promise.all([
		loadItemViews(rows.map((r) => r.itemId)),
		copyViews(rows, viewerId),
	]);
	return valued(
		rows.flatMap((r, i) => {
			const item = asCopy(views.get(String(r.itemId)), copies[i]);
			return item
				? [{ inventoryItemId: String(r._id), item, itemId: item.id }]
				: [];
		})
	);
}

/** The viewer's own items, tradable or not, for the picker. */
export async function ownInventory(userId: Id): Promise<LiveTradeInventory> {
	const entries = await runPromise(tradeInventoryEffect(userId));
	return {
		items: await valued(
			entries.map(({ inventoryItemId, item, refusals }) => ({
				inventoryItemId,
				item,
				itemId: item.id,
				lockReason: refusals?.trade,
			}))
		),
	};
}

/* ---------------------------------- table --------------------------------- */

/** One table for the player at it; null when it is not theirs. */
export async function tableView(
	row: TableRow | null,
	viewerId: Id
): Promise<LiveTrade | null> {
	const you = row && seatOf(row, viewerId);
	if (!(row && you)) {
		return null;
	}
	const [items, players, balance] = await Promise.all([
		tableItems(row, viewerId),
		loadPlayers([row.redId, row.bluId]),
		getBalances(viewerId),
	]);
	return {
		balance: { credits: balance?.credits ?? 0, gems: balance?.gems ?? 0 },
		id: String(row._id),
		items,
		messages: row.messages.map(({ at, id, seat, text }) => ({
			at,
			id,
			seat,
			text,
		})),
		now: Date.now(),
		players: {
			blu: players.get(String(row.bluId)) ?? gonePlayer(row.bluId),
			red: players.get(String(row.redId)) ?? gonePlayer(row.redId),
		},
		ref: tradeRef(row),
		rev: row.rev,
		taxPercent: row.taxPercent,
		trade: row.state,
		you,
	};
}

export const readTable = async (id: Id, viewerId: Id) =>
	tableView(await loadTable(id), viewerId);

/* --------------------------------- waiting -------------------------------- */

/** The viewer's own table and the invites they can still answer. */
export async function liveTradeStatus(
	userId: Id,
	at = new Date()
): Promise<LiveTradeStatus> {
	const me = toObjectId(userId);
	const time = at.getTime();
	const [own, asked] = await Promise.all([
		LiveTradeModel.findOne({
			open: true,
			seatedIds: me,
		}).lean<TableRow>(),
		LiveTradeModel.find({
			bluId: me,
			createdAt: { $gt: new Date(time - INVITE_TTL_MS) },
			open: true,
			// The inviter's page is still open.
			"seen.red": { $gt: new Date(time - SILENT_MS) },
			"state.phase": "invited",
		})
			.sort({ createdAt: -1 })
			.limit(5)
			.lean<TableRow[]>(),
	]);
	const current =
		own && (isLive(own.state) || inviteLeft(own.state, time) > 0) ? own : null;
	const people = await loadPlayers([
		...(current ? [partnerIdOf(current, me)] : []),
		...asked.map((row) => row.redId),
	]);
	const person = (id: ObjectId) => people.get(String(id)) ?? gonePlayer(id);
	return {
		current: current && {
			id: String(current._id),
			partner: person(partnerIdOf(current, me)),
		},
		invites: asked.map((row) => ({
			createdAt: row.state.createdAt,
			from: person(row.redId),
			id: String(row._id),
		})),
		now: time,
	};
}

/* -------------------------------- candidates ------------------------------ */

const RECENT_TRADES = 50;

/** Players the viewer traded with lately, the newest first. */
async function recentPartners(me: ObjectId): Promise<string[]> {
	const pick = { partnerId: 1, senderId: 1 } as const;
	const recent = (field: "partnerId" | "senderId") =>
		TradeOfferModel.find({ [field]: me, status: "accepted" }, pick)
			.sort({ createdAt: -1 })
			.limit(RECENT_TRADES)
			.lean<{ partnerId: ObjectId; senderId: ObjectId }[]>();
	const [sent, got] = await Promise.all([
		recent("senderId"),
		recent("partnerId"),
	]);
	return [
		...sent.map((offer) => String(offer.partnerId)),
		...got.map((offer) => String(offer.senderId)),
	];
}

/** Friends and earlier trade partners who are on Titan right now. */
export async function liveTradeCandidates(
	userId: Id,
	at = new Date()
): Promise<LiveTradeCandidates> {
	const me = toObjectId(userId);
	const [friends, partners] = await Promise.all([
		mutualFriends(me, 200),
		recentPartners(me),
	]);
	const known = [
		...new Set([...friends.map((f) => String(f.userId)), ...partners]),
	].filter((id) => id !== String(me));
	if (known.length === 0) {
		return { candidates: [] };
	}
	const online = await ProfileModel.find(
		{
			lastSeenWebAt: { $gte: new Date(at.getTime() - ONLINE_MS) },
			userId: { $in: known.map(toObjectId) },
		},
		PLAYER_FIELDS
	)
		.sort({ lastSeenWebAt: -1 })
		.limit(LIVE_TRADE_CANDIDATES * 2)
		.lean<PlayerLean[]>();
	const blocked = await blockedEitherWay(
		me,
		online.map((p) => p.userId)
	);
	const open = await Promise.all(
		online.map(
			async (p) =>
				!blocked.has(String(p.userId)) &&
				(await titanOfferAccess(
					p.settings?.tradeOffersTitan,
					false,
					me,
					p.userId
				)) === "ok"
		)
	);
	const shown = online
		.filter((_, i) => open[i])
		.slice(0, LIVE_TRADE_CANDIDATES);
	const [players, busyRows] = await Promise.all([
		toPlayers(shown),
		LiveTradeModel.find(
			{
				open: true,
				seatedIds: { $in: shown.map((p) => p.userId) },
				"state.phase": { $ne: "invited" },
			},
			{ seatedIds: 1 }
		).lean<Pick<TableRow, "seatedIds">[]>(),
	]);
	const busy = new Set(busyRows.flatMap((r) => r.seatedIds.map(String)));
	const candidates = shown.flatMap((p): InviteCandidate[] => {
		const user = players.get(String(p.userId));
		const sits = busy.has(String(p.userId));
		return user
			? [{ busy: sits, note: sits ? "In a trade" : "Online", user }]
			: [];
	});
	return { candidates };
}
