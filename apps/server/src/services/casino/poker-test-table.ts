// Players at the Scrap table of poker with chosen cards (#848), for the tests
// that need the database.
import { expect } from "bun:test";

import type { PokerPlay } from "@hype/contracts/poker-rules";
import {
	CasinoTableRoundModel,
	CasinoTableSeatModel,
	CasinoTableStackModel,
	LedgerEntryModel,
	SessionModel,
} from "@hype/db";

import { makeMove, playDueRounds } from "./poker";
import { sit } from "./poker-chairs";
import { stackDeck } from "./poker-test-deck";
import { makeUser, profileOf, type TestUser } from "./test-helpers";

export const TABLE = "scrap" as const;
export const OPEN = { status: "open", table: TABLE } as const;

export const coinsOf = async (user: TestUser) =>
	(await profileOf(user.id))?.luckycoins ?? 0;

/** Ledger rows of a player: reason and coins, oldest first. */
export const ledgerOf = async (user: TestUser) =>
	(
		await LedgerEntryModel.find({ userId: user.userId }).sort({ _id: 1 }).lean()
	).map((row) => [row.reason, row.delta]);

export const stackRow = (user: TestUser) =>
	CasinoTableStackModel.findOne({ userId: user.userId }).lean();

/** The coins in front of a player; null without a chair. */
export const stackOf = async (user: TestUser) =>
	(await stackRow(user))?.coins ?? null;

/** Every coin there is: in the wallets, in the stacks and in the open pots. */
export async function allCoins(users: readonly TestUser[]): Promise<number> {
	const wallets = await Promise.all(users.map(coinsOf));
	const stacks = await CasinoTableStackModel.find().lean();
	const pots = await CasinoTableSeatModel.find({ status: "open" }).lean();
	return [...wallets, ...[...stacks, ...pots].map(({ coins }) => coins)].reduce(
		(sum, coins) => sum + coins,
		0
	);
}

export const openRow = async () => {
	const round = await CasinoTableRoundModel.findOne(OPEN).lean();
	if (!round) {
		throw new Error("No open round");
	}
	return { ...round, step: round.step ?? 0 };
};

export const sitAt = (user: TestUser, place: number, coins = 100) =>
	sit(user.id, { coins, place, table: TABLE });

/** One player with 200 coins on each chair from 0 on, with these stacks. */
export async function seatPlayers(...stacks: number[]): Promise<TestUser[]> {
	const users: TestUser[] = [];
	for (const [place, coins] of stacks.entries()) {
		// biome-ignore lint/performance/noAwaitInLoops: one chair after the other
		const user = await makeUser({ luckycoins: 200 });
		await sitAt(user, place, coins);
		users.push(user);
	}
	return users;
}

/** The cards of the open round, set for the test. */
export const fixDeck = (cards: Parameters<typeof stackDeck>[0]) =>
	CasinoTableRoundModel.updateOne(OPEN, { $set: { result: stackDeck(cards) } });

/** The pause or the turn is over now. */
export const endTime = () =>
	CasinoTableRoundModel.updateOne(OPEN, {
		$set: { closesAt: new Date(Date.now() - 1000) },
	});

export const later = () => new Date(Date.now() + 60_000);

/** The time is up: the cards are dealt, or the turn is missed. */
export async function timeUp() {
	await endTime();
	expect(await playDueRounds()).toEqual({ failed: [], moved: 1 });
}

/** The move the page would send for the hand as it stands. */
export async function moveInput(move: PokerPlay, to?: number) {
	const { number, step } = await openRow();
	return {
		move,
		round: number,
		step,
		table: TABLE,
		...(to === undefined ? {} : { to }),
	};
}

export async function moveNow(user: TestUser, move: PokerPlay, to?: number) {
	await makeMove(user.id, await moveInput(move, to));
}

/** Two players with 100 coins each; place 0 has the button and acts first. */
export async function headsUp(
	cards?: Parameters<typeof stackDeck>[0]
): Promise<[TestUser, TestUser]> {
	const [a, b] = await seatPlayers(100, 100);
	if (!(a && b)) {
		throw new Error("Two players expected");
	}
	if (cards) {
		await fixDeck(cards);
	}
	await timeUp();
	return [a, b];
}

/** A sign-in of a player from one internet connection. */
export const signIn = (user: TestUser, ipAddress: string) =>
	SessionModel.create({
		createdAt: new Date(),
		expiresAt: new Date(Date.now() + 86_400_000),
		ipAddress,
		token: `poker-${user.id}`,
		userId: user.userId,
	});
