// bun test apps/server/src/services/workshop/vote-bet-settle.test.ts
// The end of the bets on a vote (#397): by its result, or with every stake
// given back, once, whatever ends the vote and however often it is asked.
import { beforeEach, describe, expect, test } from "bun:test";
import { NotificationModel, VoteModel, VoteResultModel } from "@hype/db";

import {
	clearCollections,
	codeOf,
	makeUser,
	setupTestDb,
	type TestUser,
} from "../casino/test-helpers";
import { returnHeldCoins } from "../coinflip/return-held-coins";
import {
	addBallots,
	afterEnd,
	betCoins,
	betOf,
	coinsOf,
	ledgerOf,
	player,
	poolOf,
	type SeededVote,
	seedVote,
	staffer,
} from "./vote-bet.fixtures";
import { endDueVoteBets } from "./vote-bet-settle";
import { acceptVote, castVote, closeVote, deleteVote } from "./votes";

setupTestDb("vote-bet-settle");
beforeEach(clearCollections);

let ann: TestUser;
let bob: TestUser;
let cat: TestUser;
let vote: SeededVote;

/** Ann has 100 coins on A, Bob 50 on A and Cat 60 on B, of 1,000 each. */
async function threeBets(over: Record<string, unknown> = {}) {
	vote = await seedVote(over);
	ann = await makeUser({ luckycoins: 1000 });
	bob = await makeUser({ luckycoins: 1000 });
	cat = await makeUser({ luckycoins: 1000 });
	await betCoins(ann, vote, vote.a, 100);
	await betCoins(bob, vote, vote.a, 50);
	await betCoins(cat, vote, vote.b, 60);
}

const balances = () => Promise.all([ann, bob, cat].map(coinsOf));
const ALL_BACK = [1000, 1000, 1000];

async function expectRefund(refund: string) {
	expect(await balances()).toEqual(ALL_BACK);
	const pool = await poolOf(vote.id);
	expect([pool?.status, pool?.refund]).toEqual(["refunded", refund]);
	expect(await ledgerOf(ann)).toEqual([
		["casino.votebet.stake", -100],
		["casino.votebet.returned", 100],
	]);
}

describe("at the end date", () => {
	test("the winners share the pool, once, however often the job runs", async () => {
		await threeBets();
		await addBallots(vote.id, vote.a, 2);
		await addBallots(vote.id, vote.b, 1);
		const now = afterEnd(vote);
		const runs = await Promise.all([
			endDueVoteBets(now),
			endDueVoteBets(now),
			endDueVoteBets(now),
		]);
		expect(runs.reduce((sum, run) => sum + run.ended, 0)).toBe(1);
		expect(runs.flatMap((run) => run.failed)).toEqual([]);
		expect(await endDueVoteBets(now)).toEqual({ ended: 0, failed: [] });
		// 210 coins by 100 and 50.
		expect(await balances()).toEqual([1040, 1020, 940]);
		expect(await ledgerOf(ann)).toEqual([
			["casino.votebet.stake", -100],
			["casino.votebet.won", 140],
		]);
		expect(await ledgerOf(cat)).toEqual([["casino.votebet.stake", -60]]);
		const mine = await betOf(ann, vote.id);
		expect([mine?.status, mine?.payout]).toEqual(["won", 140]);
		expect((await betOf(cat, vote.id))?.status).toBe("lost");
		const pool = await poolOf(vote.id);
		expect(pool?.status).toBe("settled");
		expect(String(pool?.winnerOptionId)).toBe(vote.a);
		const told = await NotificationModel.find({}).sort({ type: 1 }).lean();
		expect(told.map((row) => row.type)).toEqual([
			"votebet.lost",
			"votebet.won",
			"votebet.won",
		]);
	});

	test("not a moment before it", async () => {
		await threeBets();
		const before = new Date(vote.endsAt.getTime() - 1);
		expect((await endDueVoteBets(before)).ended).toBe(0);
		expect((await endDueVoteBets(vote.endsAt)).ended).toBe(1);
	});

	test("a tie gives every stake back", async () => {
		await threeBets();
		await addBallots(vote.id, vote.a, 2);
		await addBallots(vote.id, vote.b, 2);
		await endDueVoteBets(afterEnd(vote));
		await expectRefund("tie");
	});

	test("so does a winner nobody bet on, and a vote nobody answered", async () => {
		await threeBets();
		await addBallots(vote.id, vote.c, 1);
		await endDueVoteBets(afterEnd(vote));
		await expectRefund("no-winner");
		await threeBets();
		await endDueVoteBets(afterEnd(vote));
		await expectRefund("no-votes");
	});

	test("so does a vote with bets on one option only", async () => {
		vote = await seedVote();
		ann = await makeUser({ luckycoins: 100 });
		await betCoins(ann, vote, vote.a, 100);
		await addBallots(vote.id, vote.a, 5);
		await endDueVoteBets(afterEnd(vote));
		expect(await coinsOf(ann)).toBe(100);
		expect((await poolOf(vote.id))?.refund).toBe("one-option");
	});

	test("votes of tickets never decide", async () => {
		await threeBets();
		await addBallots(vote.id, vote.a, 1);
		const bought = await addBallots(vote.id, vote.b, 5);
		await VoteResultModel.updateMany(
			{ _id: { $in: bought.map((row) => row._id) } },
			{ $set: { votingTicket: true } }
		);
		await endDueVoteBets(afterEnd(vote));
		expect(await balances()).toEqual([1040, 1020, 940]);
	});
});

describe("a vote that ends early", () => {
	test("closed by its author", async () => {
		const maker = await makeUser();
		await threeBets({ userId: maker.userId });
		await addBallots(vote.id, vote.a, 1);
		await closeVote(player(maker), vote.id, "Done");
		await expectRefund("closed");
		await endDueVoteBets(afterEnd(vote));
		expect(await balances()).toEqual(ALL_BACK);
	});

	test("closed or accepted by staff", async () => {
		await threeBets();
		await closeVote(staffer(), vote.id, "Off topic");
		await expectRefund("closed");
		await threeBets();
		await acceptVote(staffer(), vote.id);
		await expectRefund("closed");
	});

	test("deleted, also when its end date passed first", async () => {
		await threeBets();
		await deleteVote(staffer(), vote.id, "Spam", false);
		await expectRefund("deleted");
		await threeBets();
		await addBallots(vote.id, vote.a, 1);
		await VoteModel.updateOne({ _id: vote.id }, { $set: { deleted: true } });
		await endDueVoteBets(afterEnd(vote));
		await expectRefund("deleted");
	});

	test("deleted with its whole series", async () => {
		const first = await seedVote({}, false);
		await threeBets({ parentId: first.id });
		const { deleted } = await deleteVote(staffer(), first.id, "Spam", true);
		expect(deleted).toBe(2);
		await expectRefund("deleted");
	});

	test("closing and the job at the same moment pay once", async () => {
		await threeBets();
		await addBallots(vote.id, vote.a, 1);
		const codes = await Promise.all([
			codeOf(closeVote(staffer(), vote.id, "Done")),
			codeOf(endDueVoteBets(afterEnd(vote))),
		]);
		expect(codes).toEqual(["OK", "OK"]);
		const [mine] = await balances();
		// Whichever came first: everything back, or the share of the result.
		expect([1000, 1040]).toContain(mine ?? 0);
		expect(await ledgerOf(ann)).toHaveLength(2);
	});

	test("the weekly reset of Lucky Coins gives the stakes back", async () => {
		await threeBets();
		expect(await returnHeldCoins()).toBe(1);
		await expectRefund("reset");
		expect(await returnHeldCoins()).toBe(0);
	});
});

describe("a ballot", () => {
	test("is counted on the open pool, so it never passes the end", async () => {
		await threeBets();
		await castVote(player(cat), vote.id, {
			optionIds: [vote.b],
			ticket: false,
		});
		expect((await poolOf(vote.id))?.ballots).toBe(1);
	});

	test("after the end is refused", async () => {
		await threeBets({ endsAt: new Date(Date.now() - 1) });
		expect(
			await codeOf(
				castVote(player(cat), vote.id, { optionIds: [vote.b], ticket: false })
			)
		).toBe("VOTE_CLOSED");
	});
});
