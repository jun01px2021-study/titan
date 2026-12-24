// bun test apps/server/src/routes/workshop/vote-bets.routes.test.ts
// Bets on a vote over HTTP (#397): 18 and over, coins taken once for one
// Idempotency-Key, and the switch that only staff have.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import { randomUUID } from "node:crypto";
import {
	mongoose,
	ProfileModel,
	UserModel,
	VoteBetModel,
	VoteBetPoolModel,
	VoteModel,
	VoteOptionModel,
} from "@hype/db";

import { setAgeChecksForTests } from "../../lib/age-checks";
import { clearTestDatabase, resetTestDatabase } from "../../testing/db";
import { sessionUserFactory } from "../../testing/session-users";
import { loadTestApp } from "../../testing/test-app";
import { createTestClient, errorCode } from "../../testing/test-client";

const { app, authEnv } = await loadTestApp();
const call = createTestClient(app, {
	origin: authEnv.origin,
	prefix: "/api/workshop/votes",
});
const makeUser = sessionUserFactory(authEnv, {
	steamIdBase: 76_561_198_397_000_000n,
});

const DAY = 86_400_000;

/** A vote with bets on for one more day. */
async function seedVote() {
	const now = Date.now();
	const endsAt = new Date(now + 2 * DAY);
	const vote = await VoteModel.create({
		createdAt: new Date(now - DAY),
		endsAt,
		title: "Which map?",
		userId: new mongoose.Types.ObjectId(),
	});
	const [option] = await VoteOptionModel.insertMany(
		["A", "B"].map((text, position) => ({ position, text, voteId: vote._id }))
	);
	await VoteBetPoolModel.create({
		closesAt: new Date(now + DAY),
		createdAt: new Date(now),
		endsAt,
		openedBy: new mongoose.Types.ObjectId(),
		voteId: vote._id,
	});
	return { optionId: String(option?._id), path: `/${vote._id}/bets` };
}

const coinsOf = async (user: { id: string }) =>
	(await ProfileModel.findOne({ userId: user.id }).lean())?.luckycoins;
const rich = () => makeUser("user", { profile: { luckycoins: 100 } });

beforeAll(resetTestDatabase, 60_000);
beforeEach(() => setAgeChecksForTests(false));
afterAll(async () => {
	setAgeChecksForTests(false);
	await clearTestDatabase();
	await mongoose.disconnect();
}, 60_000);

describe("POST /votes/:id/bets", () => {
	test("needs a sign-in and the 18+ answer", async () => {
		const { optionId, path } = await seedVote();
		const body = { coins: 10, optionId };
		expect((await call("POST", path, { body })).status).toBe(401);
		const user = await rich();
		const answer = (ageBracket: string) =>
			UserModel.updateOne({ _id: user.id }, { $set: { ageBracket } });
		setAgeChecksForTests(true);
		await answer("16plus");
		const young = await call("POST", path, { body, user });
		expect(young.status).toBe(403);
		expect(await errorCode(young)).toBe("ADULT_CONFIRMATION_REQUIRED");
		expect(await coinsOf(user)).toBe(100);
		await answer("18plus");
		const adult = await call("POST", path, { body, user });
		expect(adult.status).toBe(200);
		expect(await adult.json()).toEqual(body);
		expect(await coinsOf(user)).toBe(90);
	});

	test("the same Idempotency-Key bets once; without one it is refused", async () => {
		const { optionId, path } = await seedVote();
		const user = await rich();
		const request = { body: { coins: 25, optionId }, key: randomUUID(), user };
		const first = await call("POST", path, request);
		const again = await call("POST", path, request);
		expect([first.status, again.status]).toEqual([200, 200]);
		expect(await again.json()).toEqual(await first.json());
		expect(await coinsOf(user)).toBe(75);
		const none = await call("POST", path, { ...request, key: null });
		expect(none.status).toBe(400);
	});

	test("whole coins of a real option, nothing else", async () => {
		const { optionId, path } = await seedVote();
		const user = await rich();
		const bodies = [
			{ coins: 0, optionId },
			{ coins: 1.5, optionId },
			{ coins: -5, optionId },
			{ coins: 5, optionId: "A" },
			{ coins: 5, items: ["x"], optionId },
		];
		const statuses = await Promise.all(
			bodies.map(
				async (body) => (await call("POST", path, { body, user })).status
			)
		);
		expect(statuses).toEqual(bodies.map(() => 400));
		expect(await coinsOf(user)).toBe(100);
	});
});

describe("PUT /votes/:id/bets", () => {
	test("players cannot switch; staff can, and off gives the coins back", async () => {
		const { optionId, path } = await seedVote();
		const user = await rich();
		const mod = await makeUser("mod");
		await call("POST", path, { body: { coins: 40, optionId }, user });
		const off = { body: { on: false } };
		expect((await call("PUT", path, off)).status).toBe(401);
		expect((await call("PUT", path, { ...off, user })).status).toBe(403);
		expect(await coinsOf(user)).toBe(60);
		const done = await call("PUT", path, { ...off, user: mod });
		expect(done.status).toBe(200);
		expect(await done.json()).toEqual({ on: false });
		expect(await coinsOf(user)).toBe(100);
		const open = { status: "open" as const, userId: user.id };
		expect(await VoteBetModel.countDocuments(open)).toBe(0);
	});
});
