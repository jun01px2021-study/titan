// GET /api/challenges/community: the current week, the top 10 and the
// signed-in viewer's own part (points and place), null when signed out.
import {
	afterAll,
	beforeAll,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";

import type { CommunityOverview } from "@hype/contracts/challenges";
import {
	CommunityChallengeContributionModel,
	CommunityChallengeModel,
	CommunityChallengeWeekModel,
	mongoose,
	ProfileModel,
} from "@hype/db";
import { Hono } from "hono";

import type { AppEnv } from "../../lib/http";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";

const DB_URL = SERVER_TEST_DB_URL;
const HOUR = 3_600_000;

process.env.DATABASE_URL = DB_URL;
process.env.JOBS_ENABLED = "false";
const { onError } = await import("../../lib/http");
const { challengesRoutes } = await import("../challenges");

setDefaultTimeout(60_000);

const app = new Hono<AppEnv>();
app.use(async (c, next) => {
	const id = c.req.header("x-test-user");
	const profile = id ? await ProfileModel.findOne({ userId: id }) : null;
	c.set(
		"user",
		id
			? ({ id, role: "user" } as unknown as NonNullable<
					AppEnv["Variables"]["user"]
				>)
			: null
	);
	c.set("profile", profile as AppEnv["Variables"]["profile"]);
	await next();
});
app.route("/api/challenges", challengesRoutes);
app.onError(onError);

let seq = 0;
async function makePlayer() {
	seq += 1;
	const userId = new mongoose.Types.ObjectId();
	const steamId = String(76_561_198_200_000_000n + BigInt(seq));
	await ProfileModel.create({ steamId, userId });
	return { steamId, userId };
}

async function overview(userId?: mongoose.Types.ObjectId) {
	const res = await app.request("/api/challenges/community", {
		headers: userId ? { "x-test-user": String(userId) } : {},
	});
	expect(res.status).toBe(200);
	return (await res.json()) as CommunityOverview;
}

beforeAll(async () => {
	if (mongoose.connection.readyState !== 1) {
		await mongoose.connect(DB_URL);
	}
	await resetTestDatabase();
});

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

describe("GET /community", () => {
	test("sends the top 10 and the viewer's own points and place", async () => {
		const challenge = await CommunityChallengeModel.create({
			name: "Deal damage",
			points: 1000,
		});
		const week = await CommunityChallengeWeekModel.create({
			challengeId: challenge._id,
			expiresAt: new Date(Date.now() + 48 * HOUR),
			goal: 1000,
			progress: 420,
			startedAt: new Date(Date.now() - HOUR),
			status: "active",
			week: 7,
		});
		const players = await Promise.all(
			Array.from({ length: 12 }, () => makePlayer())
		);
		await CommunityChallengeContributionModel.insertMany(
			players.map((p, i) => ({
				points: (i + 1) * 10,
				steamId: p.steamId,
				userId: p.userId,
				weekId: week._id,
			}))
		);
		const idle = await makePlayer();

		const out = await overview();
		expect(out.current?.participants).toBe(12);
		expect(out.current?.topContributors).toHaveLength(10);
		expect(out.current?.topContributors[0]?.points).toBe(120);
		expect(out.you).toBeNull();

		// Third from the top: 100 points, two players ahead.
		const third = players.at(9);
		if (!third) {
			throw new Error("no player");
		}
		expect((await overview(third.userId)).you).toEqual({
			points: 100,
			rank: 3,
		});
		expect((await overview(idle.userId)).you).toEqual({
			points: 0,
			rank: null,
		});
	});
});
