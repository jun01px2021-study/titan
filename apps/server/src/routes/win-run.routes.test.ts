// /api/win-run over HTTP (#213): signed-in players only, their own runs, and a
// retry with the same key changes nothing. The rules themselves:
// ../services/game/win-run/win-run.test.ts.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { WIN_RUN, winRunPrize } from "@hype/contracts/win-run";
import {
	winRunEndedSchema,
	winRunSummarySchema,
} from "@hype/contracts/win-run-api";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
process.env.GAME_REV_WATCHER = "false";
process.env.CLIENT_IP_HEADER = "x-real-ip";

const { mongoose, ProfileModel, WinRunModel } = await import("@hype/db");
const { createApp } = await import("../app");
const { auth } = await import("../services");
const { ENV } = await import("../env.server");
const { makeUser, mintSession } = await import("../authz/personas");
const { sessionCookie } = await import("../testing/session-users");

const app = createApp();
const ORIGIN = new URL(ENV.BETTER_AUTH_URL).origin;
const env = { auth, origin: ORIGIN, secret: ENV.BETTER_AUTH_SECRET };
const PATH = "/api/win-run";
const NOBODY = "0123456789abcdef01234567";
let ip = 0;

function req(
	method: string,
	path: string,
	cookie = "",
	key: string = randomUUID()
) {
	ip += 1;
	return app.request(path, {
		headers: {
			cookie,
			"idempotency-key": key,
			origin: ORIGIN,
			"x-real-ip": `10.47.0.${ip % 250}`,
		},
		method,
	});
}

async function persona(label: string) {
	const user = await makeUser(env, "user", label);
	const cookie = sessionCookie(await mintSession(env, user.id), env.secret);
	return { cookie, userId: new mongoose.Types.ObjectId(user.id) };
}

const codeOf = async (res: Response) =>
	((await res.json()) as { error: { code: string } }).error.code;

const summaryOf = async (res: Response) => {
	expect(res.status).toBe(200);
	return winRunSummarySchema.parse(await res.json());
};

const gemsOf = async (userId: InstanceType<typeof mongoose.Types.ObjectId>) =>
	(await ProfileModel.findOne({ userId }).lean())?.gems ?? 0;

beforeAll(resetTestDatabase, 60_000);
afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

test("signed out: 401 everywhere", async () => {
	for (const [method, path] of [
		["GET", PATH],
		["POST", PATH],
		["POST", `${PATH}/${NOBODY}/end`],
	] as const) {
		// biome-ignore lint/performance/noAwaitInLoops: one request at a time
		expect((await req(method, path)).status).toBe(401);
	}
});

test("start: the same key gives the same run, a new one is refused", async () => {
	const { cookie, userId } = await persona("winrun-start");
	const before = await summaryOf(await req("GET", PATH, cookie));
	expect(before).toMatchObject({
		last: [],
		run: null,
		week: { left: WIN_RUN.runsPerWeek },
	});
	const key = randomUUID();
	const first = await summaryOf(await req("POST", PATH, cookie, key));
	expect(first.run).toMatchObject({ end: null, losses: 0, wins: 0 });
	expect(first.week.left).toBe(WIN_RUN.runsPerWeek - 1);
	const again = await summaryOf(await req("POST", PATH, cookie, key));
	expect(again.run?.id).toBe(first.run?.id ?? "");
	const other = await req("POST", PATH, cookie);
	expect(other.status).toBe(409);
	expect(await codeOf(other)).toBe("WIN_RUN_ACTIVE");
	expect(await WinRunModel.countDocuments({ userId })).toBe(1);
});

test("end: paid once, also with another key", async () => {
	const { cookie, userId } = await persona("winrun-end");
	const { run } = await summaryOf(await req("POST", PATH, cookie));
	await WinRunModel.updateOne({ _id: run?.id }, { $set: { wins: 5 } });
	const prize = winRunPrize(5);
	const gems = await gemsOf(userId);
	const end = `${PATH}/${run?.id}/end`;
	for (const key of [randomUUID(), randomUUID()]) {
		// biome-ignore lint/performance/noAwaitInLoops: one after the other
		const res = await req("POST", end, cookie, key);
		expect(res.status).toBe(200);
		const { ended, summary } = winRunEndedSchema.parse(await res.json());
		expect(ended).toMatchObject({ end: "stopped", paid: prize, wins: 5 });
		expect(summary.run).toBeNull();
		expect(summary.last.map(({ id }) => id)).toEqual([run?.id ?? ""]);
	}
	expect((await gemsOf(userId)) - gems).toBe(prize?.gems ?? 0);
});

test("end: 404 for the run of somebody else, 400 for no id", async () => {
	const owner = await persona("winrun-owner");
	const other = await persona("winrun-other");
	const { run } = await summaryOf(await req("POST", PATH, owner.cookie));
	const res = await req("POST", `${PATH}/${run?.id}/end`, other.cookie);
	expect(res.status).toBe(404);
	expect(await codeOf(res)).toBe("WIN_RUN_NOT_FOUND");
	expect((await req("POST", `${PATH}/nope/end`, other.cookie)).status).toBe(
		400
	);
	expect(await WinRunModel.countDocuments({ active: true })).toBeGreaterThan(0);
});
