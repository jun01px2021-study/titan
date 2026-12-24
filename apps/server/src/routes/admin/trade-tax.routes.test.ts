// HTTP tests of the trade tax setting (#147): who may read and change it, and
// what the server refuses.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { TRADE_TAX_MAX } from "@hype/contracts/trade-tax-limits";

import {
	call,
	db,
	makeUser,
	staffLogs,
	type TestUser,
	tearDown,
} from "../../testing/staff-events-news-harness";

const PATH = "/api/admin/trade-tax";

let admin: TestUser;
let mod: TestUser;

beforeAll(async () => {
	await db.mongoose.connection.asPromise();
	mod = await makeUser("mod");
	admin = await makeUser("admin");
}, 60_000);

afterAll(tearDown, 60_000);

test("only admins read and change the tax", async () => {
	expect((await call("GET", PATH, null)).status).toBe(401);
	expect((await call("GET", PATH, mod)).status).toBe(403);
	const body = { percent: 5, reason: "less inflation" };
	expect((await call("PUT", PATH, mod, body)).status).toBe(403);
	expect(await (await call("GET", PATH, admin)).json()).toEqual({
		percent: 0,
		updatedAt: null,
	});
});

test("a change is saved and logged; a wrong percent is refused", async () => {
	const saved = await call("PUT", PATH, admin, {
		percent: 5,
		reason: "less inflation",
	});
	expect(saved.status).toBe(200);
	expect(await saved.json()).toMatchObject({ percent: 5 });
	const lines = (await staffLogs()).map((log) => log.message);
	expect(
		lines.some((line) => line?.includes("(0% -> 5%): less inflation"))
	).toBe(true);
	const wrong = [
		{ percent: TRADE_TAX_MAX + 1, reason: "too much" },
		{ percent: 2.5, reason: "not whole" },
		{ percent: 5 },
	];
	const answers = await Promise.all(
		wrong.map((body) => call("PUT", PATH, admin, body))
	);
	expect(answers.map((res) => res.status)).toEqual([400, 400, 400]);
	expect(await (await call("GET", PATH, admin)).json()).toMatchObject({
		percent: 5,
	});
});
