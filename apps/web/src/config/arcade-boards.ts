// The words and addresses of the arcade game boards (#474), shared by the
// chips, the board page and the sitemap.
import {
	ARCADE_BOARD_GAMES,
	type ArcadeBoardGame,
} from "@hype/contracts/arcade-boards";

export const ARCADE_BOARDS_PATH = "/leaderboards/arcade";

interface ArcadeBoardInfo {
	/** A game of chance: 18+, so not offered to players under 18 (#1753). */
	chance: boolean;
	/** What decides the order, under the page title. */
	description: string;
	/** While nobody is on the board. */
	empty: string;
	/** The game's name, as on its own page. */
	name: string;
}

export const ARCADE_BOARD_INFO: Readonly<
	Record<ArcadeBoardGame, ArcadeBoardInfo>
> = {
	breakthesafe: {
		chance: true,
		description: "The top 100 players by safes opened.",
		empty: "Nobody has opened a safe yet.",
		name: "Break the Safe",
	},
	climb: {
		chance: false,
		description:
			"The top 100 climbers by their best floor of all time. On the same floor, whoever got there first is ahead.",
		empty: "Nobody has climbed the tower yet.",
		name: "The Climb",
	},
	coinflips: {
		chance: true,
		description: "The top 100 players by coinflips won.",
		empty: "Nobody has won a coinflip yet.",
		name: "Coinflips",
	},
	farm: {
		chance: false,
		description: "The top 100 farmers by crops collected.",
		empty: "Nobody has collected a crop yet.",
		name: "Titan Farm",
	},
	fortune: {
		chance: true,
		description:
			"The top 100 builders by stars, from landmarks and maps built, attacks and daily goals.",
		empty: "Nobody has built a landmark yet.",
		name: "Fort Fortune",
	},
	jackpot: {
		chance: true,
		description: "The top 100 players by Super Jackpot rounds won.",
		empty: "Nobody has won a Super Jackpot yet.",
		name: "Super Jackpot",
	},
	lottery: {
		chance: true,
		description: "The top 100 players by lotteries won.",
		empty: "Nobody has won a lottery yet.",
		name: "Lottery",
	},
};

/** The board of a game: /leaderboards/arcade/jackpot. */
export const arcadeBoardPath = (game: ArcadeBoardGame): string =>
	`${ARCADE_BOARDS_PATH}/${game}`;

/** The game itself: /arcade/jackpot. */
export const arcadeGamePath = (game: ArcadeBoardGame): string =>
	`/arcade/${game}`;

export const ARCADE_BOARD_PATHS: readonly string[] =
	ARCADE_BOARD_GAMES.map(arcadeBoardPath);
