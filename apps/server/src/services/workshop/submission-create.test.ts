// bun test apps/server/src/services/workshop
// Making and rating a submission, against the local replica set
// (transactions) in a throwaway database. The attempt rule over HTTP is in
// routes/workshop/submit-attempt.routes.test.ts.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import {
	createDb,
	mongoose,
	ProfileModel,
	WorkshopSubmissionModel,
} from "@hype/db";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";
import type { Actor } from "./common";
import { attemptSubmissionId, createSubmission } from "./submission-create";
import type { SubmissionInput } from "./submission-fields";
import { rateSubmission } from "./submissions";

const ATTEMPT = "0b0f8b43-8f0a-4c1b-9d8f-3f4a0c6f0a11";
const OTHER_ATTEMPT = "0b0f8b43-8f0a-4c1b-9d8f-3f4a0c6f0a12";

async function makeUser(opts: { gems?: number } = {}): Promise<Actor> {
	const userId = new mongoose.Types.ObjectId();
	const steamId = String(
		76_561_198_000_000_000n + BigInt(Math.floor(Math.random() * 1e9))
	);
	await ProfileModel.create({
		gems: opts.gems ?? 0,
		name: "tester",
		steamId,
		userId,
	});
	return { id: String(userId), role: "user", steamId };
}

beforeAll(async () => {
	await createDb({ DATABASE_URL: SERVER_TEST_DB_URL, NODE_ENV: "test" });
	await resetTestDatabase();
}, 60_000);

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

test("an attempt's id is the player's own and does not change", () => {
	const player = "656565656565656565656565";
	const id = String(attemptSubmissionId(player, ATTEMPT));
	expect(id).toHaveLength(24);
	expect(String(attemptSubmissionId(player, ATTEMPT.toUpperCase()))).toBe(id);
	expect(String(attemptSubmissionId(player, OTHER_ATTEMPT))).not.toBe(id);
	expect(
		String(attemptSubmissionId("656565656565656565656566", ATTEMPT))
	).not.toBe(id);
});

describe("workshop submissions", () => {
	const input: SubmissionInput = {
		creator: true,
		description: "hello",
		file: "",
		itemDescription: "",
		itemImage: "",
		itemName: "Tag",
		itemPrice: 150,
		itemRarity: "Rare",
		itemType: "Name Tag",
		mapTypes: [],
		missionTypes: [],
		nametagColor: "ff0000",
		screenshots: [{ description: "", title: "s", url: "https://x.test/a.png" }],
		source: "",
		tags: ["a"],
		thumbnail: "",
		title: "My Tag",
		type: "Item",
		weaponClass: [],
		weaponDescription: "",
		weaponImage: "",
		weaponName: "",
		weaponRarity: "",
		weaponSlot: "",
		weaponStats: [],
	};

	test("requires 10 gems (not charged)", async () => {
		const poor = await makeUser({ gems: 9 });
		await expect(createSubmission(poor, input)).rejects.toThrow("10 gems");
		const rich = await makeUser({ gems: 10 });
		const { id } = await createSubmission(rich, input);
		const doc = await WorkshopSubmissionModel.findById(id).lean();
		expect(doc?.itemFunction).toBe("ff0000");
		const profile = await ProfileModel.findOne({
			userId: new mongoose.Types.ObjectId(rich.id),
		}).lean();
		expect(profile?.gems).toBe(10);
	});

	test("rating is one per user and switchable; counters stay in sync", async () => {
		const owner = await makeUser({ gems: 10 });
		const { id } = await createSubmission(owner, input);
		const rater = await makeUser();
		await Promise.all([
			rateSubmission(rater, id, true),
			rateSubmission(rater, id, true),
		]);
		let summary = await rateSubmission(rater, id, false);
		expect(summary).toMatchObject({ no: 1, total: 1, yes: 0 });
		// A rating is a vote now (./submission-votes): not on your own submission.
		await expect(rateSubmission(owner, id, true)).rejects.toThrow(
			"own submission"
		);
		summary = await rateSubmission(await makeUser(), id, true);
		expect(summary).toMatchObject({ no: 1, total: 2, yes: 1 });
		const doc = await WorkshopSubmissionModel.findById(id).lean();
		expect(doc?.ratingYes).toBe(1);
		expect(doc?.ratingNo).toBe(1);
		expect(doc?.voteScore).toBe(0);
	});
});
