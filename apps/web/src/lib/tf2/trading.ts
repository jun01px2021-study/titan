// The Outpost, titan.tf's TF2 trading board, on titan.tf's API
// (`/api/tf2/trading`, the routes in apps/server/src/routes/tf2-trading).
// Every Outpost screen reads and writes through these calls and nothing
// else; the bodies and answers are the shared contract's, so the server
// checks them again. Trades are for items, keys and metal only: the board never moves an
// item or sends a trade offer.

import type { CursorPage } from "@hype/contracts/pagination";
import type {
	Bookmark,
	BookmarkIds,
	BookmarkImportResult,
	BookmarkState,
	BumpResult,
	CatalogAttributes,
	CatalogItem,
	CatalogSearch,
	CommentDeleted,
	Inventory,
	Listing,
	ListingInput,
	ListingSide,
	PostState,
	Quality,
	Report,
	ReportInput,
	TradeComment,
} from "@hype/contracts/tf2-trading";
import {
	TF2_TRADING_API_PATH,
	TF2_TRADING_STATUS_PATH,
	type TradingStatus,
} from "@hype/contracts/tf2-trading/status";
import type { CloseAnswer } from "@hype/contracts/trade-close";

import { api } from "@/lib/api-client";

const LISTINGS = `${TF2_TRADING_API_PATH}/listings`;
const COMMENTS = `${TF2_TRADING_API_PATH}/comments`;
const BOOKMARKS = `${TF2_TRADING_API_PATH}/bookmarks`;
const ITEMS = `${TF2_TRADING_API_PATH}/items`;
/** The signed-in trader's own Steam backpack (routes/tf2-trading/backpack.ts). */
export const OWN_BACKPACK_API_PATH = `${TF2_TRADING_API_PATH}/backpack`;

const listing = (id: string) => `${LISTINGS}/${encodeURIComponent(id)}`;
const comment = (id: string) => `${COMMENTS}/${encodeURIComponent(id)}`;

/** Whether the server has the board switched on; it answers also while off. */
export function tradingStatus(): Promise<TradingStatus> {
	return api.get<TradingStatus>(TF2_TRADING_STATUS_PATH);
}

export interface ListTradesQuery {
	cursor?: string;
	/** An unusual effect, by id. */
	effect?: number;
	/** Words of an item's or an unusual effect's name. */
	q?: string;
	quality?: Quality;
	/** Which side the search looks at: have (default), want or any. */
	side?: ListingSide;
	/** live (default) or closed. */
	state?: PostState;
}

/** The board: live trades, latest bump first, searched by what they have or want. */
export function listTrades(
	query: ListTradesQuery
): Promise<CursorPage<Listing>> {
	return api.get<CursorPage<Listing>>(LISTINGS, {
		cursor: query.cursor,
		effect: query.effect,
		q: query.q,
		quality: query.quality,
		side: query.side,
		state: query.state,
	});
}

/** The signed-in trader's own trades, hidden ones included. */
export function myTrades(query: {
	cursor?: string;
	state?: PostState;
}): Promise<CursorPage<Listing>> {
	return api.get<CursorPage<Listing>>(`${LISTINGS}/mine`, {
		cursor: query.cursor,
		state: query.state,
	});
}

/** One trade; a hidden one answers 404 to all but its owner and moderators. */
export function getTrade(id: string): Promise<Listing> {
	return api.get<Listing>(listing(id));
}

/** Posts a trade: haves from the caller's own backpack, wants by item and quantity. */
export function createTrade(input: ListingInput): Promise<Listing> {
	return api.post<Listing>(LISTINGS, input);
}

/** Closes your own trade, with where it sold when you said so. */
export function closeTrade(id: string, answer: CloseAnswer): Promise<Listing> {
	return api.post<Listing>(`${listing(id)}/close`, answer);
}

/** Back to the top of the board, once per 30 minutes. */
export function bumpTrade(id: string): Promise<BumpResult> {
	return api.post<BumpResult>(`${listing(id)}/bump`);
}

/** A trade's comments, oldest first. */
export function listTradeComments(
	postId: string,
	cursor?: string
): Promise<CursorPage<TradeComment>> {
	return api.get<CursorPage<TradeComment>>(`${listing(postId)}/comments`, {
		cursor,
	});
}

export function addTradeComment(
	postId: string,
	body: string
): Promise<TradeComment> {
	return api.post<TradeComment>(`${listing(postId)}/comments`, { body });
}

/**
 * Deletes the caller's own comment. Comments are addressed by their own id;
 * the trade id keeps the call shaped like the rest of the thread's calls.
 */
export function deleteTradeComment(
	_postId: string,
	commentId: string
): Promise<CommentDeleted> {
	return api.delete<CommentDeleted>(comment(commentId));
}

/** Every trade id the signed-in trader bookmarked. */
export function bookmarkIds(): Promise<BookmarkIds> {
	return api.get<BookmarkIds>(`${BOOKMARKS}/ids`);
}

/** The signed-in trader's bookmarks, newest first, each with its trade. */
export function listBookmarks(cursor?: string): Promise<CursorPage<Bookmark>> {
	return api.get<CursorPage<Bookmark>>(BOOKMARKS, {
		cursor,
		kind: "listing",
	});
}

export function setBookmark(
	postId: string,
	bookmarked: boolean
): Promise<BookmarkState> {
	return api.put<BookmarkState>(`${listing(postId)}/bookmark`, { bookmarked });
}

/** Takes over the bookmarks the browser kept while signed out. */
export function importBookmarks(ids: string[]): Promise<BookmarkImportResult> {
	return api.post<BookmarkImportResult>(`${BOOKMARKS}/import`, { ids });
}

/**
 * The signed-in trader's own TF2 backpack, read from Steam through the
 * server. `refresh` asks Steam again unless the last read is under a minute old.
 */
export function ownBackpack(refresh?: boolean): Promise<Inventory> {
	return api.get<Inventory>(OWN_BACKPACK_API_PATH, {
		refresh: refresh ? true : undefined,
	});
}

/** TF2 items by name, class, slot or kind (the Wants picker). */
export function searchCatalog(query: CatalogSearch): Promise<CatalogItem[]> {
	return api.get<CatalogItem[]>(ITEMS, {
		class: query.class,
		kind: query.kind,
		limit: query.limit,
		q: query.q,
		slot: query.slot,
	});
}

/** Every quality, unusual effect, paint and killstreak tier an item can have. */
export function itemAttributes(): Promise<CatalogAttributes> {
	return api.get<CatalogAttributes>(`${ITEMS}/attributes`);
}

export async function reportTrade(
	postId: string,
	input: ReportInput
): Promise<void> {
	await api.post<Report>(`${listing(postId)}/report`, input);
}

export async function reportTradeComment(
	_postId: string,
	commentId: string,
	input: ReportInput
): Promise<void> {
	await api.post<Report>(`${comment(commentId)}/report`, input);
}
