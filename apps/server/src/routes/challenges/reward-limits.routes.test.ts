// The limit on challenge rewards in the Challenge Factory (#219): mods read
// it, admins set it with a reason, and the staff log keeps the change.
import { describe, expect, test } from "bun:test";
import { ServerLogModel } from "@hype/db";

import { loadParityAdminSuite } from "../admin/parity-admin.fixtures";

const { call, makeUser, staff } = await loadParityAdminSuite();

const FACTORY = "/api/challenges/factory";
const LIMIT_RE = /challenge rewards per/;
const REASON = "Too many rewards";

type Caller = (typeof staff)["admin"];

const save = (user: Caller, body: Record<string, unknown>) =>
	call("PUT", `${FACTORY}/reward-limits`, { body, user });

async function shown(user: Caller) {
	const res = await call("GET", FACTORY, { user });
	expect(res.status).toBe(200);
	return ((await res.json()) as { rewardLimits: unknown }).rewardLimits;
}

const logged = () =>
	ServerLogModel.countDocuments({
		actorId: staff.admin.id,
		message: LIMIT_RE,
	});

describe("challenge reward limits", () => {
	test("no limit until staff set one; mods read it and cannot change it", async () => {
		expect(await shown(staff.mod)).toEqual({
			canEdit: false,
			perDay: null,
			perWeek: null,
		});
		const body = { perDay: 3, perWeek: null, reason: REASON };
		expect((await save(staff.mod, body)).status).toBe(403);
		expect((await save(await makeUser("user"), body)).status).toBe(403);
		expect(await shown(staff.admin)).toEqual({
			canEdit: true,
			perDay: null,
			perWeek: null,
		});
	});

	test("refuses a limit that is not a whole number from 1, and no reason", async () => {
		for (const body of [
			{ perDay: 0, perWeek: null, reason: REASON },
			{ perDay: 1.5, perWeek: null, reason: REASON },
			{ perDay: null, perWeek: 1001, reason: REASON },
			{ perDay: 3, perWeek: null },
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: one request at a time
			expect((await save(staff.admin, body)).status).toBe(400);
		}
		expect(await logged()).toBe(0);
	});

	test("an admin sets and clears it; each change is one line in the staff log", async () => {
		const set = await save(staff.admin, {
			perDay: 3,
			perWeek: 10,
			reason: REASON,
		});
		expect(set.status).toBe(200);
		expect(await set.json()).toEqual({ perDay: 3, perWeek: 10 });
		const log = await ServerLogModel.findOne({
			actorId: staff.admin.id,
			message: LIMIT_RE,
		}).lean();
		expect(log?.message).toContain("challenge rewards per day: no limit to 3");
		expect(log?.message).toContain("rewards per week: no limit to 10");
		expect(log?.message).toContain(REASON);

		// The same numbers again change nothing and write no line.
		await save(staff.admin, { perDay: 3, perWeek: 10, reason: REASON });
		expect(await logged()).toBe(1);

		await save(staff.admin, { perDay: null, perWeek: 10, reason: REASON });
		expect(await shown(staff.mod)).toEqual({
			canEdit: false,
			perDay: null,
			perWeek: 10,
		});
		expect(await logged()).toBe(2);
	});
});
