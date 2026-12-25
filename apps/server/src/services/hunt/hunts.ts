// What every part of The Hunt (#387) shares: reading the hunt that runs, its
// cards, closing the place a card is hidden at, and giving a card back to all.
import {
	HUNT_CARD_COUNT,
	HUNT_CARD_TYPE,
	type HuntItem,
	type HuntPlayer,
	type HuntState,
	type HuntTheme,
} from "@hype/contracts/hunt";
import {
	HuntCardModel,
	HuntModel,
	InventoryItemModel,
	type mongoose,
	StoreItemModel,
} from "@hype/db";

import type { LogActor } from "../admin/logs";
import { NOT_WRAPPED } from "../inventory/wrapped";

export type Id = mongoose.Types.ObjectId;
type Session = mongoose.ClientSession;

export interface HuntDoc {
	_id: Id;
	/** Time our servers were all away (./watch.ts). */
	downMs?: number;
	endedAt?: Date | null;
	/** It ends then, also when nobody has all nine (./end.ts). */
	endsAt?: Date | null;
	gapMinutes: number;
	name: string;
	nextAt?: Date | null;
	number: number;
	prizeItemId?: Id | null;
	/** Cards that went back into play from a holder. */
	returns?: number;
	startedAt?: Date | null;
	state: HuntState;
	theme: HuntTheme;
	tickAt?: Date | null;
	winner?: {
		cards?: number;
		name?: string;
		steamId: string;
		userId: Id;
	} | null;
}

/** The clock of whoever holds a card (./watch.ts). */
export interface HuntWatch {
	active: number;
	day: string;
	gotAt: Date;
	graceAt: Date;
	graceDown: number;
	holder: Id;
	idleDown: number;
	idleSince: Date;
	seen: Id[];
	steamId: string;
	warnedAt?: Date | null;
}

export interface HuntPlacement {
	area?: string | null;
	confirmedAt?: Date | null;
	id: string;
	map: string;
	placedAt: Date;
	seenAt?: Date | null;
	serverId: Id;
}

export interface HuntCardDoc {
	_id: Id;
	backAt?: Date | null;
	card: number;
	foundAt?: Date | null;
	foundBy?: Id | null;
	foundMap?: string | null;
	foundName?: string | null;
	foundPlacement?: string | null;
	foundSteamId?: string | null;
	huntId: Id;
	itemId: Id;
	lastServerId?: Id | null;
	placement?: HuntPlacement | null;
	serial?: number | null;
	watch?: HuntWatch | null;
}

export const MINUTE_MS = 60_000;

/** The type of ledger rows and item causes that come from a hunt. */
export const HUNT_REF = "Hunt";

/** Who the staff log names for what a hunt does by itself (#2027). */
export const HUNT_ACTOR: LogActor = { id: null, name: "The Hunt" };

export const runningHunt = async (session?: Session): Promise<HuntDoc | null> =>
	await HuntModel.findOne({ state: "running" }, null, {
		session,
	}).lean<HuntDoc>();

/** The cards of a hunt, 1 to 9. */
export const cardsOf = async (
	huntId: Id,
	session?: Session
): Promise<HuntCardDoc[]> =>
	await HuntCardModel.find({ huntId }, null, { session })
		.sort({ card: 1 })
		.lean<HuntCardDoc[]>();

/**
 * The cards of `cards` this player holds now, as numbers. The serial names the
 * one copy, so a card that was traded or bought counts for its new owner. A
 * card wrapped as a present does not count: its next owner is not decided.
 */
export async function heldCards(
	cards: readonly HuntCardDoc[],
	userId: Id,
	session?: Session
): Promise<number[]> {
	const found = cards.flatMap(({ card, itemId, serial }) =>
		typeof serial === "number" ? [{ card, itemId, serial }] : []
	);
	if (found.length === 0) {
		return [];
	}
	const rows = await InventoryItemModel.find(
		{
			itemId: { $in: found.map((row) => row.itemId) },
			serial: { $in: found.map((row) => row.serial) },
			userId,
			...NOT_WRAPPED,
		},
		{ itemId: 1, serial: 1 },
		{ session }
	).lean<{ itemId: Id; serial?: number | null }[]>();
	return found
		.filter((card) =>
			rows.some(
				(row) =>
					row.serial === card.serial &&
					String(row.itemId) === String(card.itemId)
			)
		)
		.map((card) => card.card);
}

/**
 * The card that is out, else the next one to hide. A card that came back into
 * play waits until the one that is out is found.
 */
export const nextCard = (
	cards: readonly HuntCardDoc[]
): HuntCardDoc | undefined =>
	cards.find((card) => !card.foundBy && card.placement) ??
	cards.find((card) => !card.foundBy);

/** What a card is written to when anybody may find it again. */
export const backInPlay = (now: Date) => ({
	backAt: now,
	foundAt: null,
	foundBy: null,
	foundMap: null,
	foundName: null,
	foundPlacement: null,
	foundSteamId: null,
	placement: null,
	serial: null,
	watch: null,
});

/** The last hunt that ran and is over, whoever won it. */
export const lastEnded = async (session?: Session): Promise<HuntDoc | null> =>
	await HuntModel.findOne(
		{
			endedAt: { $ne: null },
			startedAt: { $ne: null },
			state: { $in: ["won", "over", "cancelled"] },
		},
		null,
		{ session }
	)
		.sort({ endedAt: -1 })
		.lean<HuntDoc>();

/** Take a card off the server it is on, if it is still at that place. */
export async function closePlacement(cardId: Id, placementId: string) {
	const res = await HuntCardModel.updateOne(
		{ _id: cardId, foundBy: null, "placement.id": placementId },
		{ $set: { placement: null } }
	);
	return res.modifiedCount > 0;
}

const ITEM_FIELDS = { image: 1, name: 1, quality: 1 } as const;

interface ItemRow {
	_id: Id;
	image?: string | null;
	name: string;
	quality?: string | null;
}

export const huntItem = (row: ItemRow): HuntItem => ({
	image: row.image ?? "",
	itemId: String(row._id),
	name: row.name,
	quality: row.quality ?? "",
});

/** Items by id, for the prizes of some hunts. */
export async function itemsById(
	ids: readonly (Id | null | undefined)[]
): Promise<Map<string, HuntItem>> {
	const wanted = ids.filter((id) => id !== null && id !== undefined);
	if (wanted.length === 0) {
		return new Map();
	}
	const rows = await StoreItemModel.find(
		{ _id: { $in: wanted } },
		ITEM_FIELDS
	).lean<ItemRow[]>();
	return new Map(rows.map((row) => [String(row._id), huntItem(row)]));
}

/** Item types that are never a prize, whatever their rarity. */
export const NOT_A_PRIZE: readonly string[] = [HUNT_CARD_TYPE, "Artwork"];

export const winnerOf = (hunt: HuntDoc): HuntPlayer | null =>
	hunt.winner
		? { name: hunt.winner.name ?? "", steamId: hunt.winner.steamId }
		: null;

/** How many cards the winner held; nine in every hunt before #2027. */
export const winnerCardsOf = (hunt: HuntDoc): number | null =>
	hunt.winner ? (hunt.winner.cards ?? HUNT_CARD_COUNT) : null;

export const iso = (at: Date | null | undefined): string | null =>
	at ? at.toISOString() : null;
