// HTTP-level checks of GET /api/stats/leaderboards/arcade/:game (#474): open
// to everybody, cacheable, as documented, and a 400 for a game without a
// board.
//   cd apps/server && bun test src/routes/stats-arcade.routes.test.ts
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import {
	ARCADE_BOARD_GAMES,
	type ArcadeGameBoard,
} from "@hype/contracts/arcade-boards";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";

const { ClimbBestModel, mongoose, ProfileModel } = await import("@hype/db");
const { createApp } = await import("../app");
const { clearCache } = await import("../services/stats/cache");
const { arcadeBoardResponse } = await import("./stats/arcade-schemas");

const app = createApp();
const PATH = "/api/stats/leaderboards/arcade";

beforeAll(async () => {
	await mongoose.connect(SERVER_TEST_DB_URL);
	await resetTestDatabase();
}, 60_000);

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
}, 60_000);

beforeEach(async () => {
	clearCache();
	await Promise.all(
		[ClimbBestModel, ProfileModel].map((model) =>
			model.collection.deleteMany({})
		)
	);
});

describe("GET /api/stats/leaderboards/arcade/:game", () => {
	test("every game answers signed out, cacheable and as documented", async () => {
		for (const game of ARCADE_BOARD_GAMES) {
			// biome-ignore lint/performance/noAwaitInLoops: one board at a time
			const res = await app.request(`${PATH}/${game}`);
			expect(res.status).toBe(200);
			expect(res.headers.get("cache-control")).toContain("public");
			const body = arcadeBoardResponse.parse(await res.json());
			expect(body.game).toBe(game);
		}
	});

	test("a row has the player's card, rank and figures", async () => {
		const userId = new mongoose.Types.ObjectId();
		await ProfileModel.create({
			name: "Climber",
			steamId: "76561198700000001",
			userId,
		});
		await ClimbBestModel.collection.insertOne({
			cls: "soldier",
			day: 0,
			floor: 42,
			reachedAt: new Date("2026-12-01T10:00:00.000Z"),
			userId,
		});
		const res = await app.request(`${PATH}/climb`);
		const body = (await res.json()) as ArcadeGameBoard;
		expect(arcadeBoardResponse.safeParse(body).success).toBe(true);
		expect(body.items).toEqual([
			{
				cls: "soldier",
				floor: 42,
				player: expect.objectContaining({
					name: "Climber",
					steamId: "76561198700000001",
				}),
				rank: 1,
				reachedAt: "2026-12-01T10:00:00.000Z",
			},
		]);
	});

	test("a game without a board is a 400", async () => {
		const res = await app.request(`${PATH}/giveaways`);
		expect(res.status).toBe(400);
		expect(await res.json()).toMatchObject({
			error: { code: "VALIDATION_ERROR" },
		});
	});
});
