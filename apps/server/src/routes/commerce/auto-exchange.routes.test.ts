// The automatic exchange over HTTP (#243): the player's own only, off until
// they turn it on at the rate they saw.
import { afterAll, beforeAll, expect, test } from "bun:test";
import type { AutoExchangeView } from "@hype/contracts/auto-exchange";
import { autoExchangeViewSchema } from "@hype/contracts/auto-exchange-schemas";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
process.env.GAME_REV_WATCHER = "false";

const { mongoose } = await import("@hype/db");
const { routeHarness } = await import("../../testing/route-harness");
const { createTestClient } = await import("../../testing/test-client");

const { app, get, makeUser, origin } = await routeHarness();
const call = createTestClient(app, { origin });

const PATH = "/api/commerce/exchange/auto";

beforeAll(resetTestDatabase, 60_000);

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
}, 60_000);

test("a guest can neither read nor set it", async () => {
	expect((await get(PATH)).status).toBe(401);
	const res = await call("PUT", PATH, { body: { on: false } });
	expect(res.status).toBe(401);
});

test("a player turns it on, only for themselves, and off again", async () => {
	const player = await makeUser("auto-player");
	const other = await makeUser("auto-other");
	const { body } = await get<AutoExchangeView>(PATH, player);
	expect(autoExchangeViewSchema.parse(body).setting).toBeNull();

	const wanted = {
		keep: 100,
		on: true,
		rateCents: body.rateCents,
		rule: { hour: 12, kind: "weekly", weekday: 0 },
	};
	const low = { ...wanted, rule: { kind: "threshold", threshold: 100 } };
	expect((await call("PUT", PATH, { body: low, user: player })).status).toBe(
		400
	);
	const stale = await call("PUT", PATH, {
		body: { ...wanted, rateCents: body.rateCents + 1 },
		user: player,
	});
	expect(stale.status).toBe(409);
	expect(await stale.json()).toMatchObject({
		error: { code: "PRICE_CHANGED" },
	});

	const saved = await call("PUT", PATH, { body: wanted, user: player });
	expect(saved.status).toBe(200);
	expect(
		autoExchangeViewSchema.parse(await saved.json()).setting
	).toMatchObject({ keep: 100, rule: wanted.rule, status: "on" });
	expect((await get<AutoExchangeView>(PATH, other)).body.setting).toBeNull();

	const off = await call("PUT", PATH, { body: { on: false }, user: player });
	expect(((await off.json()) as AutoExchangeView).setting?.status).toBe("off");
});
