// Poker (#848): the chairs and the coins on them, and whole hands from the deal
// to the side pots. No step may make a coin or lose one. What happens when
// something stops halfway: poker-recovery.test.ts.
import { beforeEach, describe, expect, test } from "bun:test";

import {
	CasinoTableRoundModel,
	CasinoTableSeatModel,
	CasinoTableStackModel,
	DelayedJobModel,
	NotificationModel,
} from "@hype/db";

import { clearCache } from "../stats/cache";
import { makeMove, playDueRounds } from "./poker";
import { leave, sit, sitOut, topUp } from "./poker-chairs";
import {
	allCoins,
	coinsOf,
	fixDeck,
	headsUp,
	later,
	ledgerOf,
	moveInput,
	moveNow,
	OPEN,
	openRow,
	seatPlayers,
	signIn,
	sitAt,
	stackOf,
	stackRow,
	TABLE,
	timeUp,
} from "./poker-test-table";
import { getOwnHands, getTable } from "./poker-views";
import {
	clearCollections,
	codeOf,
	makeUser,
	setupTestDb,
	type TestUser,
} from "./test-helpers";

const BOARD = "2h 7d 9s Jh 3s";

setupTestDb("poker");
beforeEach(async () => {
	await clearCollections();
	await DelayedJobModel.deleteMany({});
	clearCache();
});

const setOut = (user: TestUser, out: boolean) =>
	sitOut(user.id, { out, table: TABLE });
const addCoins = (user: TestUser, coins: number) =>
	topUp(user.id, { coins, table: TABLE });
const leaveNow = (user: TestUser) => leave(user.id, { table: TABLE });

describe("sitting down", () => {
	test("takes the coins once; the second player starts the clock", async () => {
		const [a] = await seatPlayers(100);
		expect(a && (await coinsOf(a))).toBe(100);
		expect(a && (await ledgerOf(a))).toEqual([["casino.poker.stake", -100]]);
		const alone = await getTable(TABLE, a?.id ?? null);
		expect(alone.mine).toBe(0);
		expect(alone.round).toMatchObject({ endsAt: null, playing: false });

		const b = await makeUser({ luckycoins: 200 });
		await sitAt(b, 4);
		const both = await getTable(TABLE, b.id);
		expect(both.mine).toBe(4);
		expect(both.round.endsAt).not.toBeNull();
		expect(both.round.seats.map(({ place, stack }) => [place, stack])).toEqual([
			[0, 100],
			[4, 100],
		]);
		expect(both.tables[0]).toEqual({ players: 2, table: TABLE });

		const c = await makeUser({ luckycoins: 200 });
		await sitAt(c, 2);
		expect((await getTable(TABLE, c.id)).round.endsAt).toBe(both.round.endsAt);
	});

	test("the limits of the table and a short balance take nothing", async () => {
		const user = await makeUser({ luckycoins: 50 });
		expect(await codeOf(sitAt(user, 0, 39))).toBe("BUY_IN");
		expect(await codeOf(sitAt(user, 0, 201))).toBe("BUY_IN");
		expect(await codeOf(sitAt(user, 0, 100))).toBe("INSUFFICIENT");
		expect(await coinsOf(user)).toBe(50);
		expect(await ledgerOf(user)).toEqual([]);
		expect(await stackOf(user)).toBeNull();
	});

	test("two players on one chair at the same moment: one of them gets it", async () => {
		const users = await Promise.all(
			[1, 2].map(() => makeUser({ luckycoins: 200 }))
		);
		const codes = await Promise.all(
			users.map((user) => codeOf(sitAt(user, 3)))
		);
		expect(codes.sort()).toEqual(["CHAIR_TAKEN", "OK"]);
		expect(await CasinoTableStackModel.countDocuments()).toBe(1);
		expect(await allCoins(users)).toBe(400);
	});

	test("one player gets one chair, also with two requests at once", async () => {
		const user = await makeUser({ luckycoins: 200 });
		const codes = await Promise.all(
			[1, 2].map((place) => codeOf(sitAt(user, place)))
		);
		expect(codes.sort()).toEqual(["ALREADY_SEATED", "OK"]);
		expect(await coinsOf(user)).toBe(100);
	});

	test("two accounts from one connection never share a table, nobody is named", async () => {
		const a = await makeUser({ luckycoins: 200 }, "first-account");
		const b = await makeUser({ luckycoins: 200 }, "second-account");
		await signIn(a, "203.0.113.24");
		await signIn(b, "203.0.113.24");
		const codes = await Promise.all([codeOf(sitAt(a, 0)), codeOf(sitAt(b, 1))]);
		expect(codes.sort()).toEqual(["OK", "SAME_CONNECTION"]);
		expect(await allCoins([a, b])).toBe(400);

		const refused = (await stackOf(a)) === null ? a : b;
		const seated = refused === a ? b : a;
		const error = await sitAt(refused, 5).catch((e: Error) => e);
		const text = (error as Error).message;
		expect(text).not.toContain(seated.name);
		expect(text).not.toContain(seated.id);
		expect(text).not.toContain("203.0.113.24");
		expect(await coinsOf(refused)).toBe(200);
	});

	test("somebody from another connection is welcome", async () => {
		const a = await makeUser({ luckycoins: 200 });
		const b = await makeUser({ luckycoins: 200 });
		await signIn(a, "203.0.113.24");
		await signIn(b, "198.51.100.7");
		expect(await codeOf(sitAt(a, 0))).toBe("OK");
		expect(await codeOf(sitAt(b, 1))).toBe("OK");
	});
});

describe("between two hands", () => {
	test("a top-up joins the stack, up to the limit of the table", async () => {
		const user = await makeUser({ luckycoins: 500 });
		expect(await codeOf(addCoins(user, 10))).toBe("NOT_SEATED");
		await sitAt(user, 0, 100);
		await addCoins(user, 60);
		expect(await stackOf(user)).toBe(160);
		expect(await codeOf(addCoins(user, 41))).toBe("BUY_IN");
		expect(await coinsOf(user)).toBe(340);
	});

	test("nobody adds coins to a hand they play; after folding they can", async () => {
		const [a, b, c] = await seatPlayers(100, 100, 100);
		await timeUp();
		if (!(a && b && c)) {
			throw new Error("Three players expected");
		}
		expect(await codeOf(addCoins(a, 10))).toBe("IN_HAND");
		await moveNow(a, "fold");
		await addCoins(a, 10);
		expect(await stackOf(a)).toBe(110);
		await moveNow(b, "fold");
		expect(await stackOf(a)).toBe(110);
		expect(await stackOf(c)).toBe(101);
		expect(await allCoins([a, b, c])).toBe(600);
	});

	test("no hand is dealt while fewer than two are ready", async () => {
		const [a] = await seatPlayers(100, 100);
		if (!a) {
			throw new Error("A player expected");
		}
		await setOut(a, true);
		expect((await openRow()).closesAt).toBeUndefined();
		expect(await playDueRounds(later())).toEqual({ failed: [], moved: 0 });
		expect((await openRow()).phase).toBe("betting");
		await setOut(a, false);
		expect((await openRow()).closesAt).toBeDefined();
	});

	test("a second request to sit out does not make the break longer", async () => {
		const [a] = await seatPlayers(100);
		if (!a) {
			throw new Error("A player expected");
		}
		await setOut(a, true);
		const first = (await stackRow(a))?.outSince;
		await setOut(a, true);
		expect((await stackRow(a))?.outSince).toEqual(first as Date);
	});

	test("leaving pays the stack once", async () => {
		const [a] = await seatPlayers(100);
		if (!a) {
			throw new Error("A player expected");
		}
		await Promise.all([leaveNow(a), leaveNow(a)]);
		await leaveNow(a);
		expect(await coinsOf(a)).toBe(200);
		expect(await ledgerOf(a)).toEqual([
			["casino.poker.stake", -100],
			["casino.poker.won", 100],
		]);
	});
});

describe("a hand", () => {
	test("the blinds, a call and four rounds of checks end in a showdown", async () => {
		const [a, b] = await headsUp({
			board: BOARD,
			// The first left of the button is place 1.
			seats: ["Kc Kd", "Ac Ad"],
		});
		const { round } = await getTable(TABLE, null);
		expect(round).toMatchObject({ board: [], button: 0, playing: true });
		expect(round.turn).toBe(0);
		expect(round.seats.map(({ hand, stack }) => [hand?.bet, stack])).toEqual([
			[1, 99],
			[2, 98],
		]);
		await moveNow(a, "call");
		await moveNow(b, "check");
		expect((await getTable(TABLE, null)).round.board).toEqual(
			BOARD.split(" ").slice(0, 3)
		);
		for (const _street of ["flop", "turn", "river"]) {
			// biome-ignore lint/performance/noAwaitInLoops: one move after the other
			await moveNow(b, "check");
			await moveNow(a, "check");
		}
		const { last, round: next } = await getTable(TABLE, null);
		expect(last?.board).toEqual(BOARD.split(" "));
		expect(last?.seats.map(({ hand }) => hand?.payout)).toEqual([4, 0]);
		expect(last?.seats[0]?.hand?.cards).toEqual(["Ac", "Ad"]);
		expect(await stackOf(a)).toBe(102);
		expect(await stackOf(b)).toBe(98);
		expect(next.playing).toBe(false);
		expect(next.endsAt).not.toBeNull();
	});

	test("two requests for one turn make one move", async () => {
		const [a, b] = await headsUp();
		const input = await moveInput("raise", 10);
		const codes = await Promise.all([
			codeOf(makeMove(a.id, input)),
			codeOf(makeMove(a.id, input)),
		]);
		expect(codes.sort()).toEqual(["OK", "TURN_OVER"]);
		expect(await stackOf(a)).toBe(90);
		expect(await allCoins([a, b])).toBe(400);
	});

	test("a move out of turn or against the rules changes nothing", async () => {
		const [a, b] = await headsUp();
		const before = await openRow();
		expect(await codeOf(moveNow(b, "check"))).toBe("TURN_OVER");
		expect(await codeOf(moveNow(a, "check"))).toBe("MOVE_NOT_ALLOWED");
		expect(await codeOf(moveNow(a, "raise", 3))).toBe("MOVE_NOT_ALLOWED");
		expect(await codeOf(moveNow(a, "raise", 101))).toBe("MOVE_NOT_ALLOWED");
		const stranger = await makeUser({ luckycoins: 200 });
		expect(await codeOf(moveNow(stranger, "fold"))).toBe("TURN_OVER");
		expect((await openRow()).step).toBe(before.step);
		expect(await stackOf(a)).toBe(99);
	});

	test("three all in: the main pot and the side pot go to their winners", async () => {
		const users = await seatPlayers(40, 80, 160);
		const [a, b, c] = users;
		if (!(a && b && c)) {
			throw new Error("Three players expected");
		}
		await fixDeck({ board: BOARD, seats: ["Kc Kd", "Qc Qd", "Ac Ad"] });
		await timeUp();
		await moveNow(a, "raise", 40);
		await moveNow(b, "raise", 80);
		await moveNow(c, "call");
		// 120 for the aces, 80 for the kings, and nothing for the queens.
		expect(await Promise.all(users.map(stackOf))).toEqual([120, 80, 80]);
		const { last } = await getTable(TABLE, null);
		expect(last?.seats.map(({ hand }) => hand?.payout)).toEqual([120, 80, 0]);
		expect(last?.seats.map(({ hand }) => hand?.cards.length)).toEqual([
			2, 2, 2,
		]);
		expect(await allCoins(users)).toBe(600);
	});

	test("a lost stack keeps the chair for a top-up", async () => {
		const [a, b] = await headsUp({
			board: BOARD,
			seats: ["Kc Kd", "Ac Ad"],
		});
		await moveNow(a, "raise", 100);
		await moveNow(b, "call");
		expect(await stackOf(a)).toBe(200);
		expect(await stackOf(b)).toBe(0);
		expect((await openRow()).closesAt).toBeUndefined();
		expect(await codeOf(setOut(b, false))).toBe("BUY_IN");
		await addCoins(b, 100);
		expect((await stackRow(b))?.outSince).toBeUndefined();
		expect((await openRow()).closesAt).toBeDefined();
	});
});

describe("time is up", () => {
	test("a missed turn folds when there is a bet to pay", async () => {
		const [a, b] = await headsUp();
		await timeUp();
		expect(await stackOf(a)).toBe(99);
		expect(await stackOf(b)).toBe(101);
		expect((await stackRow(a))?.misses).toBe(1);
		expect((await stackRow(b))?.misses).toBe(0);
	});

	test("who misses two hands in a row gives the chair away, coins and all", async () => {
		const [a, b] = await headsUp();
		await timeUp();
		// The next hand: place 1 has the button now and acts first.
		await timeUp();
		await moveNow(b, "call");
		// Checking is free, so the missed turns check.
		await timeUp();
		for (const _street of ["flop", "turn", "river"]) {
			// biome-ignore lint/performance/noAwaitInLoops: one move after the other
			await timeUp();
			await moveNow(b, "check");
		}
		expect(await stackOf(a)).toBeNull();
		expect(await stackOf(b)).not.toBeNull();
		expect(await allCoins([a, b])).toBe(400);
		expect(
			await NotificationModel.countDocuments({
				recipientId: a.userId,
				type: "poker.stood-up",
			})
		).toBe(1);
		expect((await openRow()).closesAt).toBeUndefined();
	});

	test("a break that is too long gives the chair away", async () => {
		const [a, b] = await seatPlayers(100, 100);
		if (!(a && b)) {
			throw new Error("Two players expected");
		}
		await setOut(a, true);
		await playDueRounds();
		expect(await stackOf(a)).toBe(100);
		await CasinoTableStackModel.updateOne(
			{ userId: a.userId },
			{ $set: { outSince: new Date(Date.now() - 11 * 60_000) } }
		);
		await Promise.all([playDueRounds(), playDueRounds()]);
		expect(await stackOf(a)).toBeNull();
		expect(await coinsOf(a)).toBe(200);
		expect(await stackOf(b)).toBe(100);
	});
});

describe("leaving in a hand", () => {
	test("folds, pays what is left once, and the other player wins", async () => {
		const [a, b] = await headsUp();
		await moveNow(a, "raise", 20);
		await leaveNow(b);
		await leaveNow(b);
		expect(await coinsOf(b)).toBe(198);
		expect(await stackOf(b)).toBeNull();
		expect(await stackOf(a)).toBe(102);
		expect(await allCoins([a, b])).toBe(400);
		expect((await openRow()).closesAt).toBeUndefined();
		const own = await getOwnHands(b.id, undefined, 10);
		expect(own.items[0]).toMatchObject({ coins: 2, folded: true, payout: 0 });
	});

	test("out of turn, the hand goes on and the chair is not free yet", async () => {
		const users = await seatPlayers(100, 100, 100);
		const [a, b, c] = users;
		if (!(a && b && c)) {
			throw new Error("Three players expected");
		}
		await timeUp();
		const { closesAt } = await openRow();
		await leaveNow(c);
		expect(await coinsOf(c)).toBe(198);
		const { round } = await getTable(TABLE, c.id);
		expect(round.turn).toBe(0);
		expect((await openRow()).closesAt).toEqual(closesAt as Date);
		expect(round.seats[2]).toMatchObject({ out: true, place: 2, stack: 0 });
		const d = await makeUser({ luckycoins: 200 });
		expect(await codeOf(sitAt(d, 2))).toBe("CHAIR_TAKEN");
		expect(await codeOf(sitAt(c, 3))).toBe("IN_HAND");
		await moveNow(a, "fold");
		expect(await codeOf(sitAt(d, 2))).toBe("OK");
		expect(await allCoins([...users, d])).toBe(800);
	});

	test("all in, the hand is played to its end and then paid", async () => {
		const [a, b] = await headsUp({
			board: BOARD,
			seats: ["Kc Kd", "Ac Ad"],
		});
		await moveNow(a, "raise", 100);
		await leaveNow(a);
		expect(await stackOf(a)).toBe(0);
		expect(await coinsOf(a)).toBe(100);
		await moveNow(b, "call");
		expect(await stackOf(a)).toBeNull();
		expect(await coinsOf(a)).toBe(300);
		expect(await allCoins([a, b])).toBe(400);
	});
});

test("every table has one open hand, whatever comes at the same moment", async () => {
	await Promise.all([1, 2, 3, 4].map(() => getTable(TABLE, null)));
	const user = await makeUser({ luckycoins: 1000 });
	await sit(user.id, { coins: 200, place: 0, table: "reclaimed" });
	expect(await CasinoTableRoundModel.countDocuments(OPEN)).toBe(1);
	expect(await CasinoTableSeatModel.countDocuments()).toBe(0);
	const { tables } = await getTable(TABLE, user.id);
	expect(tables.map(({ players }) => players)).toEqual([0, 1, 0]);
});
