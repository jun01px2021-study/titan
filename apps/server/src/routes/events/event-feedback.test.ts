// HTTP tests of the feedback on an event (#389): the comment is cleaned and
// limited, banned players cannot send one, and the hosts read what a player
// cannot.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import type { EventFeedbackView } from "@hype/contracts/event-feedback";

import {
	call,
	db,
	makeUser,
	type TestUser,
	tearDown,
} from "../../testing/staff-events-news-harness";

const {
	EventFeedbackModel,
	EventModel,
	EventRegistrationModel,
	mongoose,
	UserModel,
} = db;

const HOUR = 3_600_000;
const ago = (hours: number) => new Date(Date.now() - hours * HOUR);

let host: TestUser;
let mod: TestUser;
let path = "";

/** A player who said they would come. */
async function guest() {
	const user = await makeUser();
	await EventRegistrationModel.create({
		eventId: path.split("/")[3],
		respondedAt: ago(4),
		response: "yes",
		userId: user.id,
	});
	return user;
}

const read = async (user: TestUser | null) => {
	const res = await call("GET", path, user);
	expect(res.status).toBe(200);
	return (await res.json()) as EventFeedbackView;
};

beforeAll(async () => {
	await mongoose.connection.asPromise();
	host = await makeUser();
	mod = await makeUser("mod");
	const event = await EventModel.create({
		endAt: ago(1),
		hostId: host.id,
		startAt: ago(3),
		title: "Boss Night",
	});
	path = `/api/events/${String(event._id)}/feedback`;
}, 60_000);

afterAll(tearDown, 60_000);

describe("PUT /api/events/:id/feedback", () => {
	test("saves a rating with a cleaned comment", async () => {
		const player = await guest();
		const res = await call("PUT", path, player, {
			comment: "  Great\u0000 night  ",
			rating: 5,
		});
		expect(res.status).toBe(200);
		const view = (await res.json()) as EventFeedbackView;
		expect(view.mine).toEqual({
			comment: "Great night",
			commentRemoved: false,
			rating: 5,
		});
		expect(view.summary).toBeNull();
	});

	test("refuses a wrong rating, a huge comment, and people who are signed out", async () => {
		const player = await guest();
		for (const body of [
			{ rating: 0 },
			{ rating: 6 },
			{ rating: 2.5 },
			{ comment: "x".repeat(2000), rating: 3 },
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: one case after another
			expect((await call("PUT", path, player, body)).status).toBe(400);
		}
		expect((await call("PUT", path, null, { rating: 3 })).status).toBe(401);
	});

	test("a banned player cannot send one", async () => {
		const player = await guest();
		await UserModel.updateOne({ _id: player.id }, { $set: { banned: true } });
		const res = await call("PUT", path, player, { rating: 1 });
		expect([401, 403]).toContain(res.status);
		expect(await EventFeedbackModel.exists({ userId: player.id })).toBeNull();
	});
});

describe("reading and removing", () => {
	test("the host reads the summary, a player and a visitor do not", async () => {
		expect((await read(host)).summary?.count).toBeGreaterThan(0);
		expect((await read(await makeUser())).summary).toBeNull();
		expect((await read(null)).summary).toBeNull();
	});

	test("staff take a comment off with a reason, a player cannot", async () => {
		const player = await guest();
		await call("PUT", path, player, { comment: "Rude words", rating: 1 });
		const row = await EventFeedbackModel.findOne({ userId: player.id }).lean();
		const remove = `${path}/${String(row?._id)}/remove`;
		expect((await call("POST", remove, host, { reason: "no" })).status).toBe(
			403
		);
		expect((await call("POST", remove, mod, {})).status).toBe(400);
		const done = await call("POST", remove, mod, { reason: "insult" });
		expect(done.status).toBe(200);
		expect((await read(player)).mine).toMatchObject({
			comment: "",
			commentRemoved: true,
		});
	});
});
