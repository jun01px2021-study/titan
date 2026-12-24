// HTTP tests of the event fee (#396): the price a player sees, the exact
// replay of a creation that charges once, and who may change the setting.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import type { EventFee, EventFeeSettings } from "@hype/contracts/event-fee";

import {
	app,
	call,
	db,
	errorCode,
	makeUser,
	staffLogs,
	type TestUser,
	tearDown,
} from "../../testing/staff-events-news-harness";

const { EventModel, mongoose, ProfileModel, RateLimitModel } = db;

const HOUR = 3_600_000;
const at = (ms: number) => new Date(Date.now() + ms).toISOString();
const body = (gems?: number) => ({
	endAt: at(3 * HOUR),
	gems,
	startAt: at(2 * HOUR),
	title: "Paid night",
});

const setGems = (user: TestUser, gems: number) =>
	ProfileModel.updateOne({ userId: user.id }, { $set: { gems } });
const gemsOf = async (user: TestUser) =>
	(await ProfileModel.findOne({ userId: user.id }).lean())?.gems;
const price = async (user: TestUser) =>
	((await (await call("GET", "/api/events/fee", user)).json()) as EventFee)
		.gems;

let host: TestUser;
let mod: TestUser;
let admin: TestUser;

beforeAll(async () => {
	await mongoose.connection.asPromise();
	host = await makeUser();
	mod = await makeUser("mod");
	admin = await makeUser("admin");
}, 60_000);

afterAll(tearDown, 60_000);

describe("the price", () => {
	test("is 100 gems for a player, nothing for staff, and needs a login", async () => {
		expect(await price(host)).toBe(100);
		expect(await price(mod)).toBe(0);
		expect((await call("GET", "/api/events/fee", null)).status).toBe(401);
	});

	test("too few gems and a price that was not shown are refused", async () => {
		await RateLimitModel.deleteMany({});
		await setGems(host, 40);
		const poor = await call("POST", "/api/events", host, body(100));
		expect(poor.status).toBe(400);
		expect(await errorCode(poor)).toBe("INSUFFICIENT_FUNDS");
		await setGems(host, 400);
		const unseen = await call("POST", "/api/events", host, body());
		expect(unseen.status).toBe(409);
		expect(await errorCode(unseen)).toBe("PRICE_CHANGED");
		expect(await gemsOf(host)).toBe(400);
	});

	test("the same request twice creates one event and charges once", async () => {
		await RateLimitModel.deleteMany({});
		await EventModel.deleteMany({});
		await setGems(host, 400);
		const url = new URL((await import("../../env.server")).ENV.BETTER_AUTH_URL);
		const request = {
			body: JSON.stringify(body(100)),
			headers: {
				"content-type": "application/json",
				cookie: host.cookie,
				"idempotency-key": randomUUID(),
				origin: url.origin,
			},
			method: "POST",
		};
		const first = await app.request("/api/events", request);
		const second = await app.request("/api/events", request);
		expect([first.status, second.status]).toEqual([201, 201]);
		expect(await second.json()).toEqual(await first.json());
		expect(await EventModel.countDocuments({})).toBe(1);
		expect(await gemsOf(host)).toBe(300);
	});
});

describe("the setting", () => {
	const PATH = "/api/events/admin/fee";

	test("only admins read and change it, with a reason", async () => {
		for (const user of [host, mod]) {
			// biome-ignore lint/performance/noAwaitInLoops: one case after another
			expect((await call("GET", PATH, user)).status).toBe(403);
			const res = await call("PUT", PATH, user, { gems: 1, reason: "nope" });
			expect(res.status).toBe(403);
		}
		expect((await call("PUT", PATH, admin, { gems: 1 })).status).toBe(400);
		const wrong = await call("PUT", PATH, admin, { gems: -1, reason: "typo" });
		expect(wrong.status).toBe(400);

		const saved = await call("PUT", PATH, admin, {
			gems: 0,
			reason: "free week",
		});
		expect(saved.status).toBe(200);
		expect(((await saved.json()) as EventFeeSettings).gems).toBe(0);
		expect(await price(host)).toBe(0);
		expect((await staffLogs()).at(-1)?.message).toContain("free week");
	});
});
