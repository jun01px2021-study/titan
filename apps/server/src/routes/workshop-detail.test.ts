// The submission page read, `GET /workshop/submissions/:id`: its parts are read
// side by side with the count of the view (#1459), and all are in the answer.
import { afterAll, describe, expect, test } from "bun:test";
import type { WorkshopDetail } from "@hype/contracts/workshop";

import { clearTestDatabase } from "../testing/db";
import {
	call,
	db,
	makeUser,
	oid,
	seedSubmission,
} from "../testing/workshop-social";

const {
	mongoose,
	WorkshopChangelogModel,
	WorkshopImageModel,
	WorkshopStatModel,
	WorkshopSubmissionModel,
} = db;

const viewsOf = async (id: string) =>
	(await WorkshopSubmissionModel.findById(id).lean())?.views;

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
}, 60_000);

describe("GET /submissions/:id", () => {
	test("the answer has the view it counted; view=0 counts none", async () => {
		const id = await seedSubmission(await makeUser(), { views: 4 });
		const path = `/submissions/${id}`;

		const seen = await call<WorkshopDetail>("GET", path, null);
		expect(seen.status).toBe(200);
		expect(seen.body.submission.views).toBe(5);

		const again = await call<WorkshopDetail>("GET", `${path}?view=0`, null);
		expect(again.body.submission.views).toBe(5);
		expect(await viewsOf(id)).toBe(5);
	});

	test("pictures and stats come in their order, changelogs with their author", async () => {
		const owner = await makeUser();
		const helper = await makeUser();
		const id = await seedSubmission(owner);
		const workshopId = oid(id);
		await Promise.all([
			WorkshopImageModel.create([
				{ position: 1, url: "https://img.test/b.png", workshopId },
				{ position: 0, url: "https://img.test/a.png", workshopId },
			]),
			WorkshopStatModel.create([
				{ description: "second", position: 1, workshopId },
				{ description: "first", position: 0, workshopId },
			]),
			WorkshopChangelogModel.create({
				title: "New paint",
				userId: oid(helper.id),
				workshopId,
			}),
		]);

		const { body } = await call<WorkshopDetail>(
			"GET",
			`/submissions/${id}`,
			owner
		);
		expect(body.images.map((i) => i.url)).toEqual([
			"https://img.test/a.png",
			"https://img.test/b.png",
		]);
		expect(body.stats.map((s) => s.description)).toEqual(["first", "second"]);
		expect(body.changelogs).toHaveLength(1);
		expect(body.changelogs[0]).toMatchObject({
			author: { id: helper.id },
			title: "New paint",
		});
		expect(body.submission.author).toMatchObject({ id: owner.id });
		expect(body.permissions.canEdit).toBe(true);
	});

	test("a deleted one is not found and counts no view", async () => {
		const id = await seedSubmission(await makeUser(), {
			deleted: true,
			views: 2,
		});
		expect((await call("GET", `/submissions/${id}`, null)).status).toBe(404);
		expect(await viewsOf(id)).toBe(2);
	});
});
