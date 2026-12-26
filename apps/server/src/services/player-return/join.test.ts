// What a join's row gets after the join (#2091): the launcher at the start,
// and how the loading ended from session.end.
//
// Run: bun test src/services/player-return/join.test.ts
import { beforeAll, beforeEach, expect, test } from "bun:test";
import { ServerConnectModel, SessionModel, UserModel } from "@hype/db";

import type { App } from "../../app";
import { clearGameDb, setupGameTests } from "../game/testing/setup";
import { createSimServer } from "../game/testing/sim";

const A = "76561198000000001";
let app: App;

beforeAll(async () => {
	app = await setupGameTests();
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
});

const joins = () =>
	ServerConnectModel.find({ steamId: A }).sort({ createdAt: 1, _id: 1 }).lean();

test("the join keeps whether the player got in, and after how long", async () => {
	const sim = await createSimServer(app);
	const first = sim.connect(A);
	await sim.flush();
	sim.disconnect(A, "Disconnect by user.", { entered: true, loadSeconds: 95 });
	await sim.flush();
	const second = sim.connect(A);
	await sim.flush();
	sim.disconnect(A, "timed out", { entered: false });
	await sim.flush();

	const rows = await joins();
	expect(rows).toHaveLength(2);
	expect(rows.find((row) => row.sessionId === first)).toMatchObject({
		entered: true,
		launcher: false,
		loadSeconds: 95,
	});
	const left = rows.find((row) => row.sessionId === second);
	expect(left?.entered).toBe(false);
	expect(left?.loadSeconds).toBeUndefined();
});

test("a game server that cannot tell leaves the join as not recorded", async () => {
	const sim = await createSimServer(app);
	sim.connect(A);
	await sim.flush();
	sim.disconnect(A);
	await sim.flush();
	expect((await joins())[0]?.entered).toBeUndefined();
});

test("a player signed in to the launcher joins with it", async () => {
	const sim = await createSimServer(app);
	sim.connect(A);
	await sim.flush();
	const user = await UserModel.findOne({ steamId: A }).lean();
	if (!user?._id) {
		throw new Error("the test user is missing");
	}
	await SessionModel.create({
		expiresAt: new Date(Date.now() + 86_400_000),
		token: "launcher",
		userAgent: "TitanDesktop/1.0.0",
		userId: user._id,
	});
	sim.disconnect(A);
	sim.connect(A);
	await sim.flush();
	expect((await joins()).map((row) => row.launcher).sort()).toEqual([
		false,
		true,
	]);
});
