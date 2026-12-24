// The `!votes` menu (#117): the open votes, one vote, and the ballot cast in
// game, which is the website's: one per account, for a player on the server.
//
// Run: bun test src/services/game/players-chat/votes-menu.test.ts
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import {
	mongoose,
	ProfileModel,
	UserModel,
	VoteModel,
	VoteOptionModel,
	VoteResultModel,
} from "@hype/db";
import {
	PlayerVoteResponse,
	PlayerVotesResponse,
	VoteBallotResponse,
} from "@hype/game-contract";

import type { App } from "../../../app";
import { castVote } from "../../workshop/votes";
import { setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";
import {
	A,
	B,
	getJson,
	PLAYERS_CHAT_MODELS,
	resetPlayersChat,
} from "./testing";
import { DAY_MS } from "./util";

let app: App;
let sim: SimServer;

beforeAll(async () => {
	app = await setupGameTests([
		...PLAYERS_CHAT_MODELS,
		"Vote",
		"VoteOption",
		"VoteResult",
	]);
}, 120_000);

beforeEach(async () => {
	await resetPlayersChat();
	sim = await createSimServer(app);
	sim.connect(A);
	await sim.flush();
});

const days = (count: number) => new Date(Date.now() + count * DAY_MS);

async function seedVote(more: Record<string, unknown> = {}) {
	const vote = await VoteModel.create({
		createdAt: days(-1),
		title: "Which map?",
		userId: new mongoose.Types.ObjectId(),
		...more,
	});
	const options = await VoteOptionModel.insertMany(
		["Badwater", "Granary {red}", "Upward"].map((text, position) => ({
			position,
			text,
			voteId: vote._id,
		}))
	);
	return {
		id: String(vote._id),
		options: options.map((option) => String(option._id)),
	};
}

async function readVote(id: string): Promise<PlayerVoteResponse> {
	const { body, status } = await getJson(sim, `/players/${A}/votes/${id}`);
	expect(status).toBe(200);
	return PlayerVoteResponse.parse(body);
}

const cast = (voteId: string, optionIds: (string | undefined)[], steamId = A) =>
	sim.request("POST", "/vote-ballot", { optionIds, steamId, voteId });

async function codeOf(answer: Response): Promise<string> {
	const body = (await answer.json()) as { error: { code: string } };
	return `${answer.status} ${body.error.code}`;
}

/** The account of the connected player, as the website knows it. */
async function actorA() {
	const profile = await ProfileModel.findOne({ steamId: A }).lean();
	return { id: String(profile?.userId), role: "user", steamId: A };
}

describe("the open votes", () => {
	test("featured first, then the newest, however old; closed ones are left out", async () => {
		const older = await seedVote({ createdAt: days(-400), title: "older" });
		await seedVote({ endsAt: days(2), title: "newer {titanred}map" });
		await seedVote({ createdAt: days(-9), official: true, title: "featured" });
		await seedVote({ endsAt: days(-0.5), title: "ended" });
		await seedVote({ result: "closed", title: "closed" });
		await seedVote({ deleted: true, title: "deleted" });
		await cast(older.id, [older.options[0]]);

		const { body, status } = await getJson(sim, `/players/${A}/votes`);
		expect(status).toBe(200);
		expect(
			PlayerVotesResponse.parse(body).items.map(
				({ featured, title, voted }) => [title, featured, voted]
			)
		).toEqual([
			["featured", true, false],
			["newer map", false, false],
			["older", false, true],
		]);
	});

	test("only for a player on the server", async () => {
		const { id } = await seedVote();
		sim.connect(B);
		await sim.flush();
		const other = await createSimServer(app);
		expect((await getJson(other, `/players/${B}/votes`)).status).toBe(403);
		expect((await getJson(other, `/players/${B}/votes/${id}`)).status).toBe(
			403
		);
		expect((await getJson(sim, `/players/${B}/votes`)).status).toBe(200);
	});

	test("a community server may not read or vote", async () => {
		const { id, options } = await seedVote();
		const community = await createSimServer(app, { trust: "community" });
		const body = { optionIds: [options[0]], steamId: A, voteId: id };
		expect((await getJson(community, `/players/${A}/votes`)).status).toBe(403);
		expect((await community.request("POST", "/vote-ballot", body)).status).toBe(
			403
		);
	});
});

describe("one vote", () => {
	test("results stay hidden until the player votes", async () => {
		const { id, options } = await seedVote({ description: "**Why**" });
		expect(await readVote(id)).toMatchObject({
			more: true,
			multiple: false,
			open: true,
			options: [
				{ id: options[0], mine: false, percent: 0, text: "Badwater" },
				{ id: options[1], mine: false, percent: 0, text: "Granary" },
				{ id: options[2], mine: false, percent: 0, text: "Upward" },
			],
			results: false,
			voted: false,
		});
		expect(await VoteModel.findById(id).lean()).toMatchObject({ views: 0 });
	});

	test("a closed vote takes no ballot; a deleted or unknown one is not there", async () => {
		const closed = await seedVote({ result: "closed_mod" });
		expect(await readVote(closed.id)).toMatchObject({ open: false });
		expect(await codeOf(await cast(closed.id, [closed.options[0]]))).toBe(
			"409 VOTE_CLOSED"
		);
		const deleted = await seedVote({ deleted: true });
		const gone = await getJson(sim, `/players/${A}/votes/${deleted.id}`);
		expect(gone.status).toBe(404);
	});
});

describe("voting in game", () => {
	test("one ballot per account, paid once, with the results in the answer", async () => {
		const { id, options } = await seedVote({ maxReward: 100, minReward: 100 });
		const before = await ProfileModel.findOne({ steamId: A }).lean();
		const answer = await cast(id, [options[1]]);
		expect(answer.status).toBe(200);
		const { payout, vote } = VoteBallotResponse.parse(await answer.json());
		expect(payout).toBe(100);
		expect(vote).toMatchObject({ results: true, voted: true, voters: 1 });
		expect(vote.options.map(({ mine, percent }) => [mine, percent])).toEqual([
			[false, 0],
			[true, 100],
			[false, 0],
		]);
		expect(vote).toEqual(await readVote(id));

		expect(await codeOf(await cast(id, [options[0]]))).toBe(
			"409 ALREADY_VOTED"
		);
		expect(await VoteResultModel.countDocuments({ voteId: id })).toBe(1);
		const after = await ProfileModel.findOne({ steamId: A }).lean();
		expect((after?.credits ?? 0) - (before?.credits ?? 0)).toBe(100);
	});

	test("a vote cast on the website counts in game", async () => {
		const { id, options } = await seedVote();
		await castVote(await actorA(), id, {
			optionIds: [options[2] as string],
			ticket: false,
		});
		expect(await readVote(id)).toMatchObject({ results: true, voted: true });
		expect(await codeOf(await cast(id, [options[0]]))).toBe(
			"409 ALREADY_VOTED"
		);
	});

	test("several options only on a multiple choice vote", async () => {
		const many = await seedVote({ allowMultiple: true });
		await cast(many.id, [many.options[0], many.options[2]]);
		const one = await seedVote();
		await cast(one.id, [one.options[0], one.options[2]]);
		const mine = async (id: string) =>
			(await readVote(id)).options.map((option) => option.mine);
		expect(await mine(many.id)).toEqual([true, false, true]);
		expect(await mine(one.id)).toEqual([true, false, false]);
	});

	test("not for a player who is elsewhere, an option of another vote or a banned account", async () => {
		const { id, options } = await seedVote();
		const other = await seedVote();
		const elsewhere = await createSimServer(app);
		const body = { optionIds: [options[0]], steamId: A, voteId: id };
		expect(
			await codeOf(await elsewhere.request("POST", "/vote-ballot", body))
		).toBe("403 NOT_PRESENT");
		expect(await codeOf(await cast(id, [other.options[0]]))).toBe(
			"400 INVALID_OPTION"
		);
		await UserModel.updateOne({ steamId: A }, { $set: { banned: true } });
		expect(await codeOf(await cast(id, [options[0]]))).toBe("403 FORBIDDEN");
		expect(await VoteResultModel.countDocuments({ voteId: id })).toBe(0);
	});
});
