// What players and staff see of birthday gifts: the DTO of one gift, the
// received and sent lists, and the sender's "pick items" list. A wrapped gift
// keeps its contents from the receiver until they unwrap it. Only day and
// month of a birthday are ever read here; there is no year to leak.
import type {
	BirthdayGift,
	BirthdayGiftablePage,
	BirthdayGiftContents,
	BirthdayGiftItem,
	BirthdayGiftList,
	BirthdayGiftLogRow,
	BirthdayGiftPerson,
} from "@hype/contracts/birthday-gifts";
import { knownWrap } from "@hype/contracts/birthday-gifts";
import { BirthdayGiftModel, InventoryItemModel } from "@hype/db";
import { cursorFilter, cursorPage, pageResult } from "@hype/db/lib/pagination";

import { cleanItemName } from "../commerce/items";
import { loadProfileCards, type ProfileCard } from "../core/user-cards";
import { MARK_FIELDS, type MarkRead } from "../inventory/copy-marks";
import { copyViews, type StoredCopy, withCopy } from "../inventory/item-copies";
import { originOfParcel } from "../inventory/item-origin";
import { wornCopyIds } from "../inventory/worn-now";
import { copyHold, loadOwnerHold } from "../market/item-hold";
import { type GiftDef, loadGiftDefs } from "../secret-santa/gift-rules";
import {
	type GiftDoc,
	giftRef,
	type Id,
	type ObjectId,
	type Session,
} from "./common";
import { copyRefusal, type GiftCopy, itemRefusal } from "./rules";

export type GiftSide = "received" | "sent" | "staff";

const person = (
	cards: Map<string, ProfileCard>,
	userId: ObjectId,
	steamId: string
): BirthdayGiftPerson => {
	const card = cards.get(String(userId));
	return {
		avatar: card?.avatar ?? "",
		name: card?.name || "A player",
		steamId: card?.steamId ?? steamId,
	};
};

export const giftItem = (
	inventoryId: Id,
	itemId: Id,
	def: GiftDef | undefined
): BirthdayGiftItem => ({
	id: String(inventoryId),
	image: def?.image ?? "",
	itemId: String(itemId),
	name: def ? cleanItemName(def.name) : "Unknown item",
	quality: def?.quality ?? "Common",
	type: def?.type ?? "Miscellaneous",
});

/**
 * The copies of a gift as `side` sees them: with the receiver once it was
 * opened, marked as this gift. Staff read what was sent, also in a present.
 */
const copiesOf = (gift: GiftDoc, side: GiftSide): StoredCopy[] => {
	const opened = gift.state === "opened";
	return gift.items.map((copy) => ({
		...copy,
		...(opened
			? {
					origin: originOfParcel(
						giftRef(gift._id).type,
						gift.senderId,
						gift.openedAt ?? gift.createdAt
					),
				}
			: {}),
		userId: opened ? gift.receiverId : gift.senderId,
		wrap: side === "staff" ? null : copy.wrap,
	}));
};

/** Who reads the gifts of `side`; null for the staff log. */
const readerOf = (side: GiftSide, gift: GiftDoc | undefined): Id | null => {
	if (side === "staff" || !gift) {
		return null;
	}
	return side === "received" ? gift.receiverId : gift.senderId;
};

/** What is inside each gift, by gift id. */
async function loadContents(
	gifts: readonly GiftDoc[],
	side: GiftSide,
	session?: Session | null
): Promise<Map<string, BirthdayGiftContents>> {
	const stored = gifts.flatMap((g) => g.items);
	const [found, views] = await Promise.all([
		loadGiftDefs(
			stored.map((i) => i.itemId),
			session
		),
		// Every gift of a list has the same reader.
		copyViews(
			gifts.flatMap((g) => copiesOf(g, side)),
			readerOf(side, gifts[0])
		),
	]);
	const defs = new Map(found.map((d) => [String(d._id), d]));
	const viewOf = new Map(stored.map((copy, i) => [copy, views[i]]));
	return new Map(
		gifts.map((gift) => [
			String(gift._id),
			{
				items: gift.items.map((copy) =>
					withCopy(
						giftItem(
							copy.inventoryItemId,
							copy.itemId,
							defs.get(String(copy.itemId))
						),
						viewOf.get(copy)
					)
				),
			},
		])
	);
}

const iso = (date: Date | null | undefined): string | null =>
	date ? date.toISOString() : null;

/** DTOs of `gifts` as `side` sees them (receivers see no contents while wrapped). */
export async function giftDtos(
	gifts: readonly GiftDoc[],
	side: GiftSide,
	session?: Session | null
): Promise<BirthdayGift[]> {
	if (gifts.length === 0) {
		return [];
	}
	const cards = await loadProfileCards(
		gifts.flatMap((g) => [g.senderId, g.receiverId]),
		{ session }
	);
	const contents = await loadContents(
		gifts.filter((g) => side !== "received" || g.state !== "wrapped"),
		side,
		session
	);
	return gifts.map((gift) => ({
		contents: contents.get(String(gift._id)) ?? null,
		createdAt: gift.createdAt.toISOString(),
		from: person(cards, gift.senderId, gift.senderSteamId),
		id: String(gift._id),
		note: gift.note,
		openedAt: iso(gift.openedAt),
		returnedAt: iso(gift.returnedAt),
		state: gift.state,
		to: person(cards, gift.receiverId, gift.receiverSteamId),
		// A row may hold a paper that is no longer offered: show the default.
		wrap: knownWrap(gift.wrap),
	}));
}

/** One gift as `side` sees it. */
export async function giftDto(
	gift: GiftDoc,
	side: GiftSide,
	session?: Session | null
): Promise<BirthdayGift> {
	const [dto] = await giftDtos([gift], side, session);
	return dto as BirthdayGift;
}

/** Gifts `userId` received (`received`) or sent (`sent`), newest first. */
export async function listGifts(
	userId: Id,
	side: "received" | "sent",
	page: { cursor?: string; limit: number }
): Promise<BirthdayGiftList> {
	const owner =
		side === "received" ? { receiverId: userId } : { senderId: userId };
	const docs = await BirthdayGiftModel.find({
		...owner,
		...cursorFilter(page.cursor),
	})
		.sort({ _id: -1 })
		.limit(page.limit + 1)
		.lean<GiftDoc[]>();
	const { items, nextCursor } = cursorPage(docs, page.limit, (d) => ({
		id: d._id,
		v: String(d._id),
	}));
	return { items: await giftDtos(items, side), nextCursor };
}

/** Staff log: every gift, newest first, optionally one state. */
export async function staffGiftLog(
	page: { cursor?: string; limit: number },
	state?: GiftDoc["state"]
): Promise<{ items: BirthdayGiftLogRow[]; nextCursor: string | null }> {
	const docs = await BirthdayGiftModel.find({
		...(state ? { state } : {}),
		...cursorFilter(page.cursor),
	})
		.sort({ _id: -1 })
		.limit(page.limit + 1)
		.lean<GiftDoc[]>();
	const { items, nextCursor } = cursorPage(docs, page.limit, (d) => ({
		id: d._id,
		v: String(d._id),
	}));
	const dtos = await giftDtos(items, "staff");
	return {
		items: dtos.map((dto, i) => ({
			...dto,
			returnedReason: items[i]?.returnedReason ?? null,
		})),
		nextCursor,
	};
}

/**
 * The sender's copies for the "pick items" list, newest first, each with
 * the reason it cannot be given (the refusals of ./rules.ts), or null.
 */
export async function listGiftable(
	userId: Id,
	page: { limit: number; page: number; skip: number }
): Promise<BirthdayGiftablePage> {
	const filter = { userId };
	const [rows, total] = await Promise.all([
		InventoryItemModel.find(filter, {
			...MARK_FIELDS,
			favourite: 1,
			heldUntil: 1,
			itemId: 1,
			"weapon.brokenAt": 1,
		})
			.sort({ _id: -1 })
			.skip(page.skip)
			.limit(page.limit)
			.lean<(GiftCopy & MarkRead)[]>(),
		InventoryItemModel.countDocuments(filter),
	]);
	const [found, views, ownerHold, worn] = await Promise.all([
		loadGiftDefs(rows.map((r) => r.itemId)),
		copyViews(
			rows.map((row) => ({ ...row, userId })),
			userId
		),
		loadOwnerHold(userId),
		wornCopyIds(
			userId,
			rows.map((r) => r.itemId)
		),
	]);
	const defs = new Map(found.map((d) => [String(d._id), d]));
	const items = rows.map((row, i) => {
		const def = defs.get(String(row.itemId));
		return {
			...withCopy(giftItem(row._id, row.itemId, def), views[i]),
			blocked:
				itemRefusal(def) ??
				copyRefusal(row, worn) ??
				copyHold(ownerHold, row)?.text ??
				null,
		};
	});
	return pageResult(items, total, page);
}
