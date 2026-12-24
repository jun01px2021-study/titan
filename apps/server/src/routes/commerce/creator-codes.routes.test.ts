// Creator code routes (#538): who may do what, and the server's limits on the
// numbers staff can set.
import { describe, expect, test } from "bun:test";

import {
	CREATOR_CODE_MAX_MONTH_CENTS,
	CREATOR_CODE_MAX_PERCENT,
} from "@hype/contracts/creator-code-limits";
import type { AdminCreatorCode } from "@hype/contracts/creator-codes";

import {
	makeUser,
	profileOf,
	setupTestDb,
	testDbUrl,
} from "../../services/commerce/test-helpers";

// The server modules connect to DATABASE_URL on import.
process.env.DATABASE_URL = testDbUrl("creatorroutes");
process.env.JOBS_ENABLED = "false";
const { call, errorCode, json } = await import("./hub-test-app");

setupTestDb("creatorroutes");

const ADMIN = "/admin/creator-codes";
const steamIdOf = async (user: Awaited<ReturnType<typeof makeUser>>) =>
	(await profileOf(user))?.steamId ?? "";

describe("creator code routes", () => {
	test("only root makes a code, within the limits", async () => {
		const staff = await makeUser();
		const body = {
			code: "RouteMaker",
			monthMaxCents: CREATOR_CODE_MAX_MONTH_CENTS,
			percent: CREATOR_CODE_MAX_PERCENT,
			steamId: await steamIdOf(await makeUser()),
		};
		expect((await call("GET", ADMIN)).status).toBe(401);
		expect((await call("GET", ADMIN, { as: staff })).status).toBe(403);
		expect(
			(await call("POST", ADMIN, { as: staff, body, role: "admin" })).status
		).toBe(403);
		for (const wrong of [
			{ percent: CREATOR_CODE_MAX_PERCENT + 1 },
			{ percent: 0 },
			{ monthMaxCents: CREATOR_CODE_MAX_MONTH_CENTS + 1 },
			{ code: "no spaces" },
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: four small requests
			const res = await call("POST", ADMIN, {
				as: staff,
				body: { ...body, ...wrong },
				role: "root",
			});
			expect(res.status).toBe(400);
		}
		const made = await call("POST", ADMIN, { as: staff, body, role: "root" });
		expect(made.status).toBe(200);
		const { id } = await json<AdminCreatorCode>(made);
		const off = await call("PUT", `${ADMIN}/${id}/disabled`, {
			as: staff,
			body: { disabled: true, reason: "Under review" },
			role: "admin",
		});
		expect((await json<AdminCreatorCode>(off)).disabledAt).not.toBeNull();
	});

	test("a player reads and sets only their own choice", async () => {
		const staff = await makeUser();
		const player = await makeUser();
		await call("POST", ADMIN, {
			as: staff,
			body: {
				code: "PlayerPick",
				monthMaxCents: 1000,
				percent: 1,
				steamId: await steamIdOf(await makeUser()),
			},
			role: "root",
		});
		expect((await call("GET", "/creator-code")).status).toBe(401);
		const missing = await call("PUT", "/creator-code", {
			as: player,
			body: { code: "nobody-has-this" },
		});
		expect(missing.status).toBe(404);
		expect(await errorCode(missing)).toBe("CREATOR_CODE_NOT_FOUND");
		const set = await call("PUT", "/creator-code", {
			as: player,
			body: { code: "playerpick" },
		});
		expect(await json(set)).toMatchObject({
			mine: null,
			supported: { active: true, code: "PlayerPick" },
		});
	});
});
