// HTTP-level checks of the season settings (#534): who may read and change
// them, and what a wrong body gets. The rules themselves are tested in
// services/progression/seasons/plan-admin.test.ts. Shared harness in
// progression-routes.fixtures.ts.
import { beforeAll, describe, expect, test } from "bun:test";

import type { SeasonPlans } from "@hype/contracts/season-plans";
import {
	SeasonGoalModel,
	SeasonModel,
	SeasonPlanModel,
	ServerLogModel,
} from "@hype/db";

import { ensureSeasons } from "../../services/progression/seasons/seasons";
import {
	makeUser,
	send,
	setupProgressionRoutes,
} from "./progression-routes.fixtures";

setupProgressionRoutes();

beforeAll(async () => {
	await Promise.all(
		[SeasonGoalModel, SeasonModel, SeasonPlanModel, ServerLogModel].map((m) =>
			m.init()
		)
	);
	await ensureSeasons(new Date());
});

const PATH = "/admin/season-plans";
const BODY = {
	boss: "merasmus",
	goals: null,
	name: "Frost Season",
	reason: "Planned with the team",
};
const as = { role: "admin" };

describe("season settings", () => {
	test("a player and a moderator can neither read nor change them", async () => {
		const user = await makeUser();
		for (const role of ["user", "mod"]) {
			// biome-ignore lint/performance/noAwaitInLoops: one role after another
			const read = await send("GET", PATH, user, null, { role });
			expect(read.status).toBe(403);
			const write = await send("PUT", `${PATH}/2`, user, BODY, { role });
			expect(write.status).toBe(403);
		}
		expect(await SeasonPlanModel.countDocuments({})).toBe(0);
	});

	test("a wrong body is refused", async () => {
		const admin = await makeUser();
		for (const patch of [
			{ boss: "hhh" },
			{ goals: { healing: 1_000_000, kills: 1, rounds: 100 } },
			{ name: "<b>Frost</b>" },
			{ reason: "" },
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: one body after another
			const res = await send(
				"PUT",
				`${PATH}/2`,
				admin,
				{ ...BODY, ...patch },
				as
			);
			expect(res.status).toBe(400);
		}
		expect(await SeasonPlanModel.countDocuments({})).toBe(0);
	});

	test("an admin saves the next season and reads it back", async () => {
		const admin = await makeUser();
		const saved = await send("PUT", `${PATH}/2`, admin, BODY, as);
		expect(saved.status).toBe(200);
		const res = await send("GET", PATH, admin, null, as);
		const { items } = (await res.json()) as SeasonPlans;
		expect(items).toHaveLength(4);
		expect(items[1]).toMatchObject({
			boss: "merasmus",
			name: "Frost Season",
			number: 2,
			running: false,
		});
		expect(items[0]?.name).toBe("Season 1");
	});
});
