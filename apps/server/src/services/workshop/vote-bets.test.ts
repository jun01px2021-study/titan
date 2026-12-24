// bun test apps/server/src/services/workshop/vote-bets.test.ts
// Betting on a vote (#397): who can bet, until when, what it costs, what staff
// can switch, and what a vote with bets no longer lets its author change.
// The end of the bets is in ./vote-bet-settle.test.ts.
import { beforeEach, describe, expect, test } from "bun:test";
import { COIN_STAKE_MAX } from "@hype/contracts/coinflip";
import { VOTE_BET_MAX_PLAYERS } from "@hype/contracts/vote-bets";
import { VoteBetModel, VoteBetPoolModel, VoteOptionModel } from "@hype/db";

import {
	clearCollections,
	codeOf,
	makeUser,
	setupTestDb,
} from "../casino/test-helpers";
import {
	addBallots,
	betCoins,
	betOf,
	coinsOf,
	ledgerOf,
	player,
	poolOf,
	seedVote,
	staffer,
} from "./vote-bet.fixtures";
import { placeVoteBet, setVoteBets } from "./vote-bets";
import { getVoteDetail } from "./vote-queries";
import { updateVote, type VoteInput } from "./votes";

setupTestDb("vote-bets");
beforeEach(clearCollections);

describe("placing a bet", () => {
	test("takes the coins once and adds to the same option", async () => {
		const vote = await seedVote();
		const ann = await makeUser({ luckycoins: 100 });
		expect(await betCoins(ann, vote, vote.a, 30)).toEqual({
			coins: 30,
			optionId: vote.a,
		});
		expect((await betCoins(ann, vote, vote.a, 20)).coins).toBe(50);
		expect(await coinsOf(ann)).toBe(50);
		expect(await ledgerOf(ann)).toEqual([
			["casino.votebet.stake", -30],
			["casino.votebet.stake", -20],
		]);
		const pool = await poolOf(vote.id);
		expect([pool?.betCount, pool?.coins]).toEqual([1, 50]);
	});

	test("one option for each player", async () => {
		const vote = await seedVote();
		const ann = await makeUser({ luckycoins: 100 });
		await betCoins(ann, vote, vote.a, 30);
		expect(await codeOf(betCoins(ann, vote, vote.b, 30))).toBe("OTHER_OPTION");
		expect(await coinsOf(ann)).toBe(70);
		expect((await poolOf(vote.id))?.coins).toBe(30);
	});

	test("two options at the same moment leave one bet", async () => {
		const vote = await seedVote();
		const ann = await makeUser({ luckycoins: 100 });
		const codes = await Promise.all(
			[vote.a, vote.b].map((option) => codeOf(betCoins(ann, vote, option, 40)))
		);
		expect(codes.sort()).toEqual(["OK", "OTHER_OPTION"]);
		expect(await coinsOf(ann)).toBe(60);
		expect(await VoteBetModel.countDocuments({})).toBe(1);
		const pool = await poolOf(vote.id);
		expect([pool?.betCount, pool?.coins]).toEqual([1, 40]);
	});

	test("the bet at the closing instant is refused, the one before counts", async () => {
		const vote = await seedVote();
		const ann = await makeUser({ luckycoins: 100 });
		const at = (ms: number) => new Date(vote.closesAt.getTime() + ms);
		expect(await codeOf(betCoins(ann, vote, vote.a, 10, at(0)))).toBe(
			"BETS_CLOSED"
		);
		expect(await codeOf(betCoins(ann, vote, vote.a, 10, at(1)))).toBe(
			"BETS_CLOSED"
		);
		expect(await coinsOf(ann)).toBe(100);
		expect(await ledgerOf(ann)).toEqual([]);
		expect(await codeOf(betCoins(ann, vote, vote.a, 10, at(-1)))).toBe("OK");
		expect(await coinsOf(ann)).toBe(90);
	});

	test("whoever made the vote cannot bet on it, staff included", async () => {
		const ann = await makeUser({ luckycoins: 100 });
		const vote = await seedVote({ userId: ann.userId });
		expect(await codeOf(betCoins(ann, vote, vote.a, 10))).toBe("OWN_VOTE");
		expect(
			await codeOf(
				placeVoteBet({ ...player(ann), role: "root" }, vote.id, {
					coins: 10,
					optionId: vote.a,
				})
			)
		).toBe("OWN_VOTE");
		expect(await coinsOf(ann)).toBe(100);
	});

	test("refusals take nothing", async () => {
		const vote = await seedVote();
		const other = await seedVote();
		const off = await seedVote({}, false);
		const ann = await makeUser({ luckycoins: 100 });
		expect(await codeOf(betCoins(ann, vote, other.a, 10))).toBe(
			"INVALID_OPTION"
		);
		expect(await codeOf(betCoins(ann, off, off.a, 10))).toBe("BETS_CLOSED");
		expect(await codeOf(betCoins(ann, vote, vote.a, 101))).toBe("INSUFFICIENT");
		await VoteBetPoolModel.updateOne(
			{ voteId: vote.id },
			{ $set: { betCount: VOTE_BET_MAX_PLAYERS } }
		);
		expect(await codeOf(betCoins(ann, vote, vote.a, 10))).toBe("POOL_FULL");
		expect(await coinsOf(ann)).toBe(100);
		expect(await VoteBetModel.countDocuments({})).toBe(0);
	});

	test("at most the largest stake on one vote, in all bets together", async () => {
		const vote = await seedVote();
		const ann = await makeUser({ luckycoins: COIN_STAKE_MAX + 10 });
		await betCoins(ann, vote, vote.a, COIN_STAKE_MAX);
		expect(await codeOf(betCoins(ann, vote, vote.a, 1))).toBe("BET_LIMIT");
		expect(await coinsOf(ann)).toBe(10);
	});
});

describe("the staff switch", () => {
	// A Wednesday; Lucky Coins are reset on 7 June 00:00 UTC.
	const NOW = new Date("2026-06-03T12:00:00.000Z");
	const TIMES = {
		createdAt: new Date("2026-06-03T06:00:00.000Z"),
		endsAt: new Date("2026-06-05T12:00:00.000Z"),
	};

	test("only staff turn bets on, once, closing 24 hours before the end", async () => {
		const ann = await makeUser();
		const vote = await seedVote({ ...TIMES, userId: ann.userId }, false);
		expect(await codeOf(setVoteBets(player(ann), vote.id, true, NOW))).toBe(
			"FORBIDDEN"
		);
		const mod = staffer();
		expect(await setVoteBets(mod, vote.id, true, NOW)).toEqual({ on: true });
		expect(await setVoteBets(mod, vote.id, true, NOW)).toEqual({ on: true });
		expect(await VoteBetPoolModel.countDocuments({})).toBe(1);
		const pool = await poolOf(vote.id);
		expect(pool?.closesAt).toEqual(new Date("2026-06-04T12:00:00.000Z"));
		expect(pool?.endsAt).toEqual(TIMES.endsAt);
		expect(String(pool?.openedBy)).toBe(mod.id);
	});

	test("two staff at the same moment open one pool", async () => {
		const vote = await seedVote(TIMES, false);
		const codes = await Promise.all(
			[1, 2].map(() => codeOf(setVoteBets(staffer(), vote.id, true, NOW)))
		);
		expect(codes).toEqual(["OK", "OK"]);
		expect(await VoteBetPoolModel.countDocuments({})).toBe(1);
	});

	test("needs an end date and no voting tickets", async () => {
		const open = await seedVote({ ...TIMES, endsAt: null }, false);
		const sold = await seedVote({ ...TIMES, allowVotingTickets: true }, false);
		expect(await codeOf(setVoteBets(staffer(), open.id, true, NOW))).toBe(
			"NO_END_DATE"
		);
		expect(await codeOf(setVoteBets(staffer(), sold.id, true, NOW))).toBe(
			"TICKETS_ALLOWED"
		);
		expect(await VoteBetPoolModel.countDocuments({})).toBe(0);
	});

	test("off gives every stake back, and on again starts at nothing", async () => {
		const vote = await seedVote();
		const ann = await makeUser({ luckycoins: 100 });
		await betCoins(ann, vote, vote.a, 60);
		await setVoteBets(staffer(), vote.id, false);
		await setVoteBets(staffer(), vote.id, false);
		expect(await coinsOf(ann)).toBe(100);
		expect(await ledgerOf(ann)).toEqual([
			["casino.votebet.stake", -60],
			["casino.votebet.returned", 60],
		]);
		expect((await poolOf(vote.id))?.refund).toBe("off");
		expect((await betOf(ann, vote.id))?.status).toBe("refunded");
		expect(await codeOf(betCoins(ann, vote, vote.a, 10))).toBe("BETS_CLOSED");
	});
});

describe("editing a vote with bets", () => {
	const edit = (endsAt: Date, over: Partial<VoteInput> = {}): VoteInput => ({
		allowMultiple: false,
		allowVotingTickets: false,
		banner: "",
		description: "Now with a text",
		endsAt,
		options: ["A", "B", "C"],
		tags: [],
		title: "Which map?",
		...over,
	});
	const optionIds = async (voteId: string) =>
		(await VoteOptionModel.find({ voteId }).sort("position").lean()).map(
			(row) => String(row._id)
		);

	test("the text can change; the options and the end stay as they are", async () => {
		const vote = await seedVote();
		// The form sends the end without its seconds.
		const minute = new Date(
			Math.floor(vote.endsAt.getTime() / 60_000) * 60_000
		);
		await updateVote(staffer(), vote.id, edit(minute));
		expect(await optionIds(vote.id)).toEqual([vote.a, vote.b, vote.c]);
		const { vote: after } = await getVoteDetail(vote.id, null, {
			countView: false,
		});
		expect(after.description).toBe("Now with a text");
		expect(after.endsAt).toEqual(vote.endsAt);
	});

	test("what players bet on cannot change until the bets are over", async () => {
		const vote = await seedVote();
		const later = new Date(vote.endsAt.getTime() + 3_600_000);
		const edits = [
			edit(later),
			{ ...edit(vote.endsAt), endsAt: null },
			edit(vote.endsAt, { title: "Which class?" }),
			edit(vote.endsAt, { options: ["A", "B"] }),
			edit(vote.endsAt, { allowMultiple: true }),
			edit(vote.endsAt, { allowVotingTickets: true }),
		];
		const codes: string[] = [];
		for (const input of edits) {
			// biome-ignore lint/performance/noAwaitInLoops: one edit after the other
			codes.push(await codeOf(updateVote(staffer(), vote.id, input)));
		}
		expect(codes).toEqual(edits.map(() => "BETS_ON"));
		await setVoteBets(staffer(), vote.id, false);
		expect(await codeOf(updateVote(staffer(), vote.id, edit(later)))).toBe(
			"OK"
		);
	});
});

describe("what the page shows", () => {
	const read = (id: string, viewer: Parameters<typeof getVoteDetail>[1]) =>
		getVoteDetail(id, viewer, { countView: false });

	test("nothing that says how the vote stands, while it is hidden", async () => {
		const vote = await seedVote();
		const ann = await makeUser({ luckycoins: 100 });
		const bob = await makeUser({ luckycoins: 100 });
		await betCoins(ann, vote, vote.a, 60);
		await addBallots(vote.id, vote.a, 3);
		for (const viewer of [null, player(bob)]) {
			// biome-ignore lint/performance/noAwaitInLoops: one reader after the other
			const page = await read(vote.id, viewer);
			expect(page.results).toBeNull();
			expect(page.resultsHidden).toBe(true);
			expect(page.bets).toMatchObject({
				betCount: 1,
				bettingOpen: true,
				coins: 60,
				mine: null,
				totals: null,
				winnerOptionId: null,
			});
		}
	});

	test("a player sees their own bet, and the coins per option after voting", async () => {
		const vote = await seedVote();
		const ann = await makeUser({ luckycoins: 100 });
		await betCoins(ann, vote, vote.a, 60);
		const before = await read(vote.id, player(ann));
		expect(before.bets?.totals).toBeNull();
		expect(before.bets?.mine).toEqual({
			coins: 60,
			optionId: vote.a,
			payout: 0,
			status: "open",
		});
		const [ballot] = await addBallots(vote.id, vote.b, 1);
		await ballot?.updateOne({ $set: { userId: ann.userId } });
		const after = await read(vote.id, player(ann));
		expect(after.results).not.toBeNull();
		expect(after.bets?.totals).toEqual([{ coins: 60, optionId: vote.a }]);
	});

	test("a vote without bets shows none and stays readable signed out", async () => {
		const vote = await seedVote({}, false);
		const page = await read(vote.id, null);
		expect(page.bets).toBeNull();
		expect(page.results).not.toBeNull();
	});

	test("the switch is for staff, and not for a vote with tickets", async () => {
		const mod = staffer();
		const ann = await makeUser();
		const canSet = async (id: string, viewer = mod) =>
			(await read(id, viewer)).permissions.canSetBets;
		const vote = await seedVote();
		expect(await canSet(vote.id)).toBe(true);
		expect(await canSet(vote.id, player(ann))).toBe(false);
		const sold = await seedVote({ allowVotingTickets: true }, false);
		expect(await canSet(sold.id)).toBe(false);
	});
});
