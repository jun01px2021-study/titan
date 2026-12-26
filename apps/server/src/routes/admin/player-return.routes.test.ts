// The staff page Retention over HTTP (#2091): admins only, saved days only.
import { expect, test } from "bun:test";
import { dayAfter, type PlayerReturn } from "@hype/contracts/player-return";
import { utcDay } from "@hype/contracts/utc-day";
import { PlayerReturnDayModel } from "@hype/db";

import { loadParityAdminSuite } from "./parity-admin.fixtures";

const { call, staff } = await loadParityAdminSuite();
const PATH = "/api/admin/retention";

test("only admins read it", async () => {
	expect((await call("GET", PATH, { user: staff.mod })).status).toBe(403);
	expect((await call("GET", PATH, { user: staff.admin })).status).toBe(200);
});

test("a wrong filter is refused", async () => {
	for (const query of ["days=7", "server=1", "launcher=maybe"]) {
		// biome-ignore lint/performance/noAwaitInLoops: one request at a time
		const res = await call("GET", `${PATH}?${query}`, { user: staff.admin });
		expect(res.status).toBe(400);
	}
});

test("a saved day reaches the page", async () => {
	const day = dayAfter(utcDay(new Date()), -1);
	await PlayerReturnDayModel.create({
		countedAt: new Date(),
		day,
		rows: [{ connected: 7, gotIn: 3, segment: "new" }],
	});
	const res = await call("GET", `${PATH}?days=90`, { user: staff.admin });
	expect(res.status).toBe(200);
	const body = (await res.json()) as PlayerReturn;
	expect(body.days).toHaveLength(1);
	expect(body.days[0]).toMatchObject({
		complete: { back1: false },
		day,
		players: { new: { connected: 7, gotIn: 3 }, returning: { connected: 0 } },
	});
});
