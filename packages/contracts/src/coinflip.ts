/**
 * Coinflip + Super Jackpot wire contracts (`/api/coinflip/*`), shared by the
 * API server and the web client.
 *
 * Both games are played with Lucky Coins only (#1770): `coins`. A game from
 * before that was played with items: its `coins` are 0, and the item lists and
 * the sums in integer cents tell what it was about.
 *
 * Every mutation (create, join, cancel, deposit) is idempotent through the
 * `Idempotency-Key` header (see ./idempotency).
 * Histories use cursor pagination (`CursorPage`, see ./pagination).
 */
import { z } from "zod";

import { itemCopySchema } from "./item-copy";

/* -------------------------------- requests -------------------------------- */

/** The most Lucky Coins one player puts into a coinflip or a jackpot round. */
export const COIN_STAKE_MAX = 1_000_000;

export const coinStakeSchema = z.number().int().min(1).max(COIN_STAKE_MAX);

/** "1 Lucky Coin", "12,000 Lucky Coins". */
export const coinsText = (coins: number): string =>
	`${coins.toLocaleString("en-US")} Lucky ${coins === 1 ? "Coin" : "Coins"}`;

export const coinflipSideSchema = z.union([z.literal(1), z.literal(2)]);
export type Side = z.infer<typeof coinflipSideSchema>;

/** Strict: a request that still sends items is refused, not played for coins. */
export const createCoinflipSchema = z.strictObject({
	coins: coinStakeSchema,
	side: coinflipSideSchema,
});
export type CreateCoinflipInput = z.infer<typeof createCoinflipSchema>;

/** `coins` is what the player was shown; the server refuses any other amount. */
export const joinCoinflipSchema = z.strictObject({ coins: coinStakeSchema });
export type JoinCoinflipInput = z.infer<typeof joinCoinflipSchema>;

export const jackpotDepositSchema = z.strictObject({ coins: coinStakeSchema });
export type JackpotDepositInput = z.infer<typeof jackpotDepositSchema>;

/* -------------------------------- responses ------------------------------- */

export interface PlayerCard {
	avatar: string;
	name: string;
	nameColor: string;
	steamId: string;
	userId: string;
}

export const itemViewSchema = z.object({
	/** What the staked copy shows of itself (#1621). */
	...itemCopySchema.shape,
	colouredName: z.string().optional(),
	description: z.string(),
	/** A text item's own text and colour, as on `MarketItem`. */
	effect: z.string().nullable().optional(),
	id: z.string(),
	image: z.string(),
	/** The item itself (`id` is the staked copy), for its preview card. */
	itemId: z.string().optional(),
	name: z.string(),
	/** Cents. */
	price: z.number(),
	quality: z.string(),
	type: z.string().optional(),
});
export type ItemView = z.infer<typeof itemViewSchema>;

export interface CoinflipSummary {
	/** Lucky Coins each side puts in; the winner gets both. 0: played with items. */
	coins: number;
	/** Comments on its page (#1636). */
	commentCount: number;
	createdAt: string;
	ended: boolean;
	endedAt: string | null;
	hash: string;
	host: PlayerCard | null;
	hostItems: ItemView[];
	hostSide: Side;
	/** Cents, in a game played with items. */
	hostSum: number;
	id: string;
	number: number;
	participant: PlayerCard | null;
	participantSide: Side;
	participantSum: number;
	total: number;
	winner: PlayerCard | null;
	/** Revealed only once ended. */
	winningSide: Side | null;
}

export interface CoinflipDetail extends CoinflipSummary {
	participantItems: ItemView[];
	publicSeed: string;
	/** Revealed only once ended. */
	serverSeed: string | null;
}

export interface CoinflipLobby {
	latest: number;
	open: CoinflipSummary[];
	recent: CoinflipSummary[];
}

export interface CoinflipStatus {
	ended: boolean;
	number: number;
	winnerSteamId: string | null;
	winningSide: Side | null;
}

export interface CoinflipVerification {
	/** Lucky Coins each side put in; 0: played with items (`total`). */
	coins: number;
	computedHash: string;
	createdAt: string;
	endedAt: string | null;
	hash: string;
	matches: boolean;
	number: number;
	publicSeed: string;
	serverSeed: string;
	total: number;
	win: Side;
	winner: PlayerCard | null;
	winningSideName: string;
}

export interface CreateCoinflipResult {
	coins: number;
	id: string;
	number: number;
}

export interface JoinResult {
	/** Lucky Coins the player put in. */
	coins: number;
	number: number;
	serverSeed: string;
	win: Side;
	winnerId: string;
	won: boolean;
}

export interface CancelCoinflipResult {
	/** Lucky Coins given back to the host. */
	coins: number;
	/** Items given back to the host (a game from before Lucky Coins). */
	items: number;
	number: number;
}

export interface JackpotParticipant {
	chance: number;
	coins: number;
	/** Cents, in a round played with items. */
	deposit: number;
	firstDepositAt: string;
	items: ItemView[];
	player: PlayerCard | null;
	tickets: { from: number; to: number };
}

export interface JackpotRound {
	/** Lucky Coins in the pot; the winner gets all of them. */
	coins: number;
	createdAt: string;
	/** When the round will be drawn (null until 2 players joined). */
	drawAt: string | null;
	ended: boolean;
	endedAt: string | null;
	hash: string;
	itemCount: number;
	/** Legacy countdown target (next half hour + 60 s) when drawAt is not set yet. */
	nextDrawAt: string;
	/** Newest deposit first. */
	participants: JackpotParticipant[];
	publicSeed: string;
	round: number;
	sum: number;
	winner: PlayerCard | null;
	winnerChance: number | null;
	winningTicket: number | null;
}

export interface JackpotViewer {
	chance: number;
	coins: number;
	entered: boolean;
}

export interface JackpotCurrent {
	round: JackpotRound;
	viewer: JackpotViewer | null;
}

export interface JackpotRoundUpdates {
	round: JackpotRound;
	viewer: JackpotViewer | null;
}

export interface JackpotResult {
	chance: number;
	coins: number;
	ended: boolean;
	message: string | null;
	round: number;
	sum: number;
	winner: PlayerCard | null;
	youWon: boolean;
}

export interface JackpotDrawResult {
	chance: number;
	coins: number;
	round: number;
	sum: number;
	winnerId: string;
}

export interface JackpotDepositResult {
	coins: number;
	round: number;
}

export interface JackpotVerification {
	/** Lucky Coins in the pot; 0: played with items (`sum`). */
	coins: number;
	computedHash: string;
	createdAt: string;
	endedAt: string | null;
	hash: string;
	matches: boolean;
	publicSeed: string;
	round: number;
	serverSeed: string;
	sum: number;
	winner: PlayerCard | null;
	winningFactor: string;
	winningTicket: number;
}
