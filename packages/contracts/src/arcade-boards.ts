/**
 * The leaderboard of each arcade game (#474), GET
 * /api/stats/leaderboards/arcade/:game. A game's id is the last part of its
 * own page (`/arcade/<id>`) and of its board (`/leaderboards/arcade/<id>`).
 * Every figure is one the server worked out itself: it drew the winner, paid
 * the harvest or played the run again.
 */
import type { ClimbClass } from "./climb";
import type { PlayerRef } from "./stats";

export const ARCADE_BOARD_GAMES = [
	"farm",
	"climb",
	"fortune",
	"coinflips",
	"jackpot",
	"lottery",
	"breakthesafe",
] as const;
export type ArcadeBoardGame = (typeof ARCADE_BOARD_GAMES)[number];

export const isArcadeBoardGame = (value: string): value is ArcadeBoardGame =>
	(ARCADE_BOARD_GAMES as readonly string[]).includes(value);

/** The games where one winner takes a pot with a value in dollars. */
export type ArcadePotGame = "breakthesafe" | "lottery";

/** The most rows of a board. */
export const ARCADE_BOARD_ROWS = 100;

interface Ranked {
	player: PlayerRef;
	rank: number;
}

export interface CoinflipsBoardRow extends Ranked {
	/** Finished coinflips lost. */
	losses: number;
	wins: number;
}

export interface PotBoardRow extends Ranked {
	/** The biggest pot won, in cents. */
	bestCents: number;
	/** All pots won added up, in cents. */
	totalCents: number;
	/** Lotteries or safes won. */
	wins: number;
}

export interface JackpotBoardRow extends Ranked {
	/** Lucky Coins of all pots won. */
	coins: number;
	/** Value of the pots won in rounds from before Lucky Coins, in cents. */
	itemsCents: number;
	wins: number;
}

export interface FarmBoardRow extends Ranked {
	harvests: number;
}

export interface ClimbBestRow extends Ranked {
	cls: ClimbClass;
	floor: number;
	/** ISO time the floor was reached. */
	reachedAt: string;
}

export interface FortuneBoardRow extends Ranked {
	/** Name of the map being built. */
	map: string;
	mapsDone: number;
	/** Stages built plus the stars earned besides. */
	stars: number;
}

/** GET /api/stats/leaderboards/arcade/:game: the top 100 of one game. */
export type ArcadeGameBoard =
	| { game: "climb"; items: ClimbBestRow[] }
	| { game: "coinflips"; items: CoinflipsBoardRow[] }
	| { game: "farm"; items: FarmBoardRow[] }
	| { game: "fortune"; items: FortuneBoardRow[] }
	| { game: "jackpot"; items: JackpotBoardRow[] }
	| { game: ArcadePotGame; items: PotBoardRow[] };
