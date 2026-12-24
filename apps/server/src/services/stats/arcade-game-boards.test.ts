// The board of each arcade game (#474) against a throwaway database: who is
// on it, in which order and with which figures, and that the farm, climb and
// fortune boards read no more than their own rows.
//   cd apps/server && bun test src/services/stats/arcade-game-boards.test.ts
import { describe, expect, test } from "bun:test";
import {
	ARCADE_BOARD_GAMES,
	type ArcadeBoardGame,
	type ArcadeGameBoard,
} from "@hype/contracts/arcade-boards";
import type { PlayerRef } from "@hype/contracts/stats";
import {
	ClimbBestModel,
	CoinflipModel,
	FarmPlotModel,
	FortuneBoardModel,
	JackpotModel,
	LotteryModel,
	SafeModel,
} from "@hype/db";

import { expectIndexed, profiledReads } from "../../testing/plan-checks";
import { arcadeGameBoard } from "./arcade-game-boards";
import {
	makeProfile,
	ObjectId,
	seed,
	setupStatsDatabase,
} from "./stats.fixtures";

setupStatsDatabase();

/** The rows of a board with the bare name for the card, to compare in one go. */
const shown = (board: ArcadeGameBoard): Record<string, unknown>[] => {
	const rows: { player: PlayerRef }[] = board.items;
	return rows.map(({ player, ...figures }) => ({
		...figures,
		name: player.name,
	}));
};
const read = async (game: ArcadeBoardGame) =>
	shown(await arcadeGameBoard(game));

describe("arcade game boards", () => {
	test("a game nobody played is an empty board", async () => {
		for (const game of ARCADE_BOARD_GAMES) {
			// biome-ignore lint/performance/noAwaitInLoops: one board at a time
			expect(await arcadeGameBoard(game)).toEqual({ game, items: [] });
		}
	});

	test("coinflips: finished wins and losses; no card, no place", async () => {
		// A low score does not keep a player off a game's own board.
		const a = await makeProfile({ name: "a", score: 0 });
		const b = await makeProfile({ name: "b", score: 900 });
		const gone = new ObjectId();
		const flip = (winner: unknown, other: unknown) => ({
			ended: true,
			hostId: winner,
			participantId: other,
			winnerId: winner,
		});
		await seed(CoinflipModel, [
			flip(a.userId, b.userId),
			flip(a.userId, b.userId),
			flip(b.userId, a.userId),
			flip(gone, a.userId),
			flip(gone, a.userId),
			flip(gone, a.userId),
			{ ended: false, hostId: a.userId, participantId: null },
		]);
		expect(await read("coinflips")).toEqual([
			{ losses: 4, name: "a", rank: 1, wins: 2 },
			{ losses: 2, name: "b", rank: 2, wins: 1 },
		]);
	});

	test("jackpot: rounds won, coins first, item pots apart", async () => {
		const a = await makeProfile({ name: "a" });
		const b = await makeProfile({ name: "b" });
		await seed(JackpotModel, [
			// From before Lucky Coins: no `coins` at all.
			{ ended: true, round: 1, sum: 5000, winnerId: a.userId },
			{ coins: 30, ended: true, round: 2, sum: 0, winnerId: b.userId },
			{ coins: 900, ended: false, round: 3, sum: 0 },
		]);
		expect(await read("jackpot")).toEqual([
			{ coins: 30, itemsCents: 0, name: "b", rank: 1, wins: 1 },
			{ coins: 0, itemsCents: 5000, name: "a", rank: 2, wins: 1 },
		]);
	});

	test("lottery and safes: finished pots, on a tie the higher total", async () => {
		const a = await makeProfile({ name: "a" });
		const b = await makeProfile({ name: "b" });
		await seed(LotteryModel, [
			{ pot: 100, status: "drawn", winnerId: a.userId },
			{ pot: 700, status: "drawn", winnerId: b.userId },
			// Drawn without a ticket: nobody won it.
			{ pot: 9000, status: "drawn", winnerId: null },
			{ pot: 9000, status: "open" },
		]);
		await seed(SafeModel, [
			{ pot: 100, status: "unlocked", winnerId: a.userId },
			{ pot: 250, status: "unlocked", winnerId: a.userId },
			{ pot: 900, status: "unlocked", winnerId: b.userId },
			{ pot: 9000, status: "exploded" },
			{ pot: 9000, status: "active" },
		]);
		expect(await read("lottery")).toEqual([
			{ bestCents: 700, name: "b", rank: 1, totalCents: 700, wins: 1 },
			{ bestCents: 100, name: "a", rank: 2, totalCents: 100, wins: 1 },
		]);
		expect(await read("breakthesafe")).toEqual([
			{ bestCents: 250, name: "a", rank: 1, totalCents: 350, wins: 2 },
			{ bestCents: 900, name: "b", rank: 2, totalCents: 900, wins: 1 },
		]);
	});

	test("farm, climb and fortune: the best first, from an index", async () => {
		await Promise.all(
			[FarmPlotModel, ClimbBestModel, FortuneBoardModel].map((model) =>
				model.createIndexes()
			)
		);
		const a = await makeProfile({ name: "a" });
		const b = await makeProfile({ name: "b" });
		const c = await makeProfile({ name: "c" });
		const who = (p: typeof a) => ({ steamId: p.steamId, userId: p.userId });
		await seed(FarmPlotModel, [
			{ ...who(a), harvests: 4 },
			{ ...who(b), harvests: 40 },
			{ ...who(c), harvests: 0 },
		]);
		const early = new Date("2026-12-01T10:00:00.000Z");
		const late = new Date("2026-12-02T10:00:00.000Z");
		const run = (p: typeof a, floor: number, reachedAt: Date, day = 0) => ({
			cls: "scout",
			day,
			floor,
			reachedAt,
			userId: p.userId,
		});
		await seed(ClimbBestModel, [
			run(a, 50, late),
			run(b, 50, early),
			run(c, 60, late),
			// A daily tower: not the all-time best.
			run(c, 99, late, 12),
		]);
		await seed(FortuneBoardModel, [
			{ ...who(a), mapIndex: 1, mapsDone: 1, stars: 27 },
			{ ...who(b), mapIndex: 0, mapsDone: 0, stars: 0 },
		]);

		expect(await read("farm")).toEqual([
			{ harvests: 40, name: "b", rank: 1 },
			{ harvests: 4, name: "a", rank: 2 },
		]);
		expect(await read("climb")).toEqual([
			{
				cls: "scout",
				floor: 60,
				name: "c",
				rank: 1,
				reachedAt: late.toISOString(),
			},
			{
				cls: "scout",
				floor: 50,
				name: "b",
				rank: 2,
				reachedAt: early.toISOString(),
			},
			{
				cls: "scout",
				floor: 50,
				name: "a",
				rank: 3,
				reachedAt: late.toISOString(),
			},
		]);
		expect(await read("fortune")).toEqual([
			{
				map: expect.any(String),
				mapsDone: 1,
				name: "a",
				rank: 1,
				stars: 27,
			},
		]);

		const ops = await profiledReads(async () => {
			await arcadeGameBoard("farm");
			await arcadeGameBoard("climb");
			await arcadeGameBoard("fortune");
		});
		// Never the empty plot, the daily tower or the board without a star.
		expectIndexed(ops, FarmPlotModel.collection.name, 2);
		expectIndexed(ops, ClimbBestModel.collection.name, 3);
		expectIndexed(ops, FortuneBoardModel.collection.name, 1);
	});
});
