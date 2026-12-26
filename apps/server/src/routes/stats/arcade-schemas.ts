// The documented answer of GET /api/stats/leaderboards/arcade/:game
// (./arcade-boards.ts).
import { ARCADE_BOARD_GAMES } from "@hype/contracts/arcade-boards";
import { climbClassSchema } from "@hype/contracts/climb";
import { playerRefSchema } from "@hype/contracts/player-ref";
import { z } from "zod";

export const arcadeBoardParam = z.object({ game: z.enum(ARCADE_BOARD_GAMES) });

const ranked = { player: playerRefSchema, rank: z.number() };

const potRow = z.object({
	bestCents: z.number().describe("The biggest pot won"),
	...ranked,
	totalCents: z.number().describe("All pots won added up"),
	wins: z.number().describe("Lotteries or safes won"),
});

const potBoard = <Game extends string>(game: Game) =>
	z.object({ game: z.literal(game), items: z.array(potRow) });

export const arcadeBoardResponse = z.discriminatedUnion("game", [
	z.object({
		game: z.literal("farm"),
		items: z.array(
			z.object({
				harvests: z.number().describe("Crops collected"),
				...ranked,
			})
		),
	}),
	z.object({
		game: z.literal("climb"),
		items: z.array(
			z.object({
				cls: climbClassSchema.describe("The class of the best run"),
				floor: z.number().describe("The best floor of all time"),
				...ranked,
				reachedAt: z.string().describe("ISO time the floor was reached"),
			})
		),
	}),
	z.object({
		game: z.literal("fortune"),
		items: z.array(
			z.object({
				map: z.string().describe("The map being built"),
				mapsDone: z.number(),
				...ranked,
				stars: z
					.number()
					.describe("Stages built plus the stars earned besides"),
			})
		),
	}),
	z.object({
		game: z.literal("coinflips"),
		items: z.array(
			z.object({
				losses: z.number(),
				...ranked,
				wins: z.number(),
			})
		),
	}),
	z.object({
		game: z.literal("jackpot"),
		items: z.array(
			z.object({
				coins: z.number().describe("Lucky Coins of all pots won"),
				itemsCents: z
					.number()
					.describe("Value of the pots won in rounds from before Lucky Coins"),
				...ranked,
				wins: z.number(),
			})
		),
	}),
	potBoard("lottery"),
	potBoard("breakthesafe"),
]);
