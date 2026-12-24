// Feedback on an event that has ended (#389) against a real database: only
// players who took part rate it, once, for a while; only the hosts and staff
// read the summary; a comment staff removed does not come back.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import {
	EventFeedbackModel,
	EventModel,
	EventRegistrationModel,
	type EventRsvpResponse,
	mongoose,
	ProfileModel,
	ServerLogModel,
	UserChallengeModel,
} from "@hype/db";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";
import { type Actor, mustLoad } from "./access";
import { eventFeedback, rateEvent, removeFeedbackComment } from "./feedback";

setDefaultTimeout(60_000);

const { ObjectId } = mongoose.Types;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const NOW = new Date();
const START = new Date(NOW.getTime() - 3 * HOUR);
const END = new Date(NOW.getTime() - HOUR);
const DURING = new Date(NOW.getTime() - 2 * HOUR);

let seq = 0;
async function person(role = "user"): Promise<Actor> {
	seq += 1;
	const actor = {
		name: `${role}-${seq}`,
		role,
		steamId: String(76_561_198_600_000_000n + BigInt(seq)),
		userId: new ObjectId().toHexString(),
	};
	await ProfileModel.create({
		name: actor.name,
		steamId: actor.steamId,
		userId: actor.userId,
	});
	return actor;
}

let host: Actor;
let coHost: Actor;
const packId = new ObjectId();

const makeEvent = async (over: Record<string, unknown> = {}) => {
	const event = await EventModel.create({
		canRegister: true,
		challengeSetId: packId,
		coHostIds: [coHost.userId],
		endAt: END,
		hostId: host.userId,
		startAt: START,
		title: "Boss Night",
		...over,
	});
	return String(event._id);
};

const answer = (
	actor: Actor,
	eventId: string,
	response: EventRsvpResponse = "yes",
	respondedAt = START
) =>
	EventRegistrationModel.create({
		eventId,
		respondedAt,
		response,
		userId: actor.userId,
	});

/** A player who said they would come. */
async function guest(eventId: string) {
	const actor = await person();
	await answer(actor, eventId);
	return actor;
}

const rate = (actor: Actor, id: string, rating = 4, comment = "", now = NOW) =>
	rateEvent(actor, id, { comment, rating }, now);

const view = async (actor: Actor | null, id: string, now = NOW) =>
	await eventFeedback(actor, await mustLoad(id), now);

beforeAll(async () => {
	await mongoose.connect(SERVER_TEST_DB_URL);
	await resetTestDatabase();
});

beforeEach(async () => {
	await clearTestDatabase();
	host = await person();
	coHost = await person();
});

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

describe("who can rate", () => {
	test("Going and Maybe can, Not going and everyone else cannot", async () => {
		const id = await makeEvent();
		for (const response of ["yes", "maybe"] as const) {
			// biome-ignore lint/performance/noAwaitInLoops: one case after another
			const actor = await person();
			await answer(actor, id, response);
			expect((await view(actor, id)).canRate).toBe(true);
			expect((await rate(actor, id)).mine?.rating).toBe(4);
		}
		const no = await person();
		await answer(no, id, "no");
		const others = [no, await person()];
		for (const actor of others) {
			// biome-ignore lint/performance/noAwaitInLoops: one case after another
			expect((await view(actor, id)).canRate).toBe(false);
			await expect(rate(actor, id)).rejects.toMatchObject({
				code: "FORBIDDEN",
			});
		}
		expect((await view(null, id)).canRate).toBe(false);
	});

	test("an answer given after the end does not count", async () => {
		const id = await makeEvent();
		const late = await person();
		await answer(late, id, "yes", NOW);
		await expect(rate(late, id)).rejects.toMatchObject({ code: "FORBIDDEN" });
	});

	test("a player who finished one of its contracts while it ran can", async () => {
		const id = await makeEvent();
		const finished = async (completedAt: Date) => {
			const actor = await person();
			await UserChallengeModel.create({
				challengeId: new ObjectId(),
				completedAt,
				setId: packId,
				status: "completed",
				steamId: actor.steamId,
				userId: actor.userId,
			});
			return (await view(actor, id)).canRate;
		};
		expect(await finished(DURING)).toBe(true);
		expect(await finished(new Date(START.getTime() - DAY))).toBe(false);
	});

	test("the hosts cannot rate their own event", async () => {
		const id = await makeEvent();
		for (const actor of [host, coHost]) {
			// biome-ignore lint/performance/noAwaitInLoops: one case after another
			await answer(actor, id);
			expect((await view(actor, id)).canRate).toBe(false);
			await expect(rate(actor, id)).rejects.toMatchObject({
				code: "FORBIDDEN",
			});
		}
	});

	test("not before the end, not 14 days later, not a hidden event", async () => {
		const id = await makeEvent();
		const actor = await guest(id);
		const later = new Date(END.getTime() + 14 * DAY);
		for (const now of [DURING, later]) {
			// biome-ignore lint/performance/noAwaitInLoops: one case after another
			const seen = await view(actor, id, now);
			expect([seen.canRate, seen.until]).toEqual([false, null]);
			await expect(rate(actor, id, 5, "", now)).rejects.toMatchObject({
				code: "INVALID_STATE",
			});
		}
		await EventModel.updateOne({ _id: id }, { pending: true });
		await expect(rate(actor, id)).rejects.toMatchObject({
			code: "INVALID_STATE",
		});
	});
});

describe("one rating per player", () => {
	test("sending it again changes it", async () => {
		const id = await makeEvent();
		const actor = await guest(id);
		await rate(actor, id, 2, "Too short");
		const changed = await rate(actor, id, 5, "Better than I thought");
		expect(changed.mine).toEqual({
			comment: "Better than I thought",
			commentRemoved: false,
			rating: 5,
		});
		expect(await EventFeedbackModel.countDocuments({})).toBe(1);
	});

	test("two at once leave one", async () => {
		const id = await makeEvent();
		const actor = await guest(id);
		await Promise.all([rate(actor, id, 3), rate(actor, id, 3)]);
		expect(await EventFeedbackModel.countDocuments({})).toBe(1);
	});
});

describe("the summary", () => {
	test("average, count, spread and comments, for the hosts and staff only", async () => {
		const id = await makeEvent();
		const [first, second] = [await guest(id), await guest(id)];
		await rate(first, id, 5, "Great bosses");
		await rate(second, id, 2);
		const readers = [host, coHost, await person("mod")];
		for (const reader of readers) {
			// biome-ignore lint/performance/noAwaitInLoops: one case after another
			const { summary } = await view(reader, id);
			expect(summary).toMatchObject({
				average: 3.5,
				commentCount: 1,
				count: 2,
				spread: [0, 1, 0, 0, 1],
			});
			expect(summary?.comments).toHaveLength(1);
			expect(summary?.comments[0]).toMatchObject({
				author: { name: first.name, steamId: first.steamId ?? "" },
				comment: "Great bosses",
				rating: 5,
			});
			expect(summary?.canRemove).toBe(reader.role === "mod");
		}
		const others = [first, await person(), null];
		for (const reader of others) {
			// biome-ignore lint/performance/noAwaitInLoops: one case after another
			expect((await view(reader, id)).summary).toBeNull();
		}
	});

	test("stays readable after the rating closes", async () => {
		const id = await makeEvent();
		await rate(await guest(id), id, 4);
		const later = new Date(END.getTime() + 60 * DAY);
		expect((await view(host, id, later)).summary?.count).toBe(1);
	});
});

describe("removing a comment", () => {
	test("keeps the rating, is logged, and an edit does not bring it back", async () => {
		const id = await makeEvent();
		const actor = await guest(id);
		const mod = await person("mod");
		await rate(actor, id, 1, "Rude words");
		const comment = (await view(mod, id)).summary?.comments[0];
		await removeFeedbackComment(mod, id, comment?.id ?? "", "insult");
		const log = await ServerLogModel.findOne({}).sort({ _id: -1 }).lean();
		expect(log?.message).toContain("reason: insult");

		const again = await rate(actor, id, 3, "Rude words again");
		expect(again.mine).toEqual({
			comment: "",
			commentRemoved: true,
			rating: 3,
		});
		const { summary } = await view(host, id);
		expect(summary).toMatchObject({ comments: [], count: 1 });
		expect(summary?.spread[2]).toBe(1);
		await expect(
			removeFeedbackComment(mod, id, comment?.id ?? "", "insult")
		).rejects.toMatchObject({ code: "NOT_FOUND" });
	});

	test("is not for players, nor for staff on their own event", async () => {
		const id = await makeEvent();
		await rate(await guest(id), id, 1, "Bad");
		const row = String((await EventFeedbackModel.findOne({}).lean())?._id);
		await expect(
			removeFeedbackComment(host, id, row, "do not like it")
		).rejects.toMatchObject({ code: "FORBIDDEN" });
		await expect(
			removeFeedbackComment({ ...host, role: "mod" }, id, row, "do not like it")
		).rejects.toMatchObject({ code: "FORBIDDEN" });
	});
});
