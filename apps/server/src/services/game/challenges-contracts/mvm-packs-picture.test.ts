// The Hellburg pack's own picture (#1856): a new pack has it, one made before
// gets it on the next run, and a picture staff chose stays.
import { beforeEach, describe, expect, test } from "bun:test";

import { ChallengeSetModel } from "@hype/db";

import { ensureMvmPacks } from "../../challenges/mvm-packs";
import { seedStore, setupSuite } from "./challenges-contracts.fixtures";

setupSuite();
beforeEach(async () => {
	await seedStore();
});

const HELLBURG = { seasonKey: "hellburg-nor_default" };
const ART = "/art/challenges/hellburg.webp";
const STAFF = "/uploads/staff.webp";

/** The pack's picture after a run of the job. */
async function pictureAfterRun() {
	await ensureMvmPacks(new Date(), () => true);
	return (await ChallengeSetModel.findOne(HELLBURG).lean())?.image;
}

describe("the Hellburg pack's picture", () => {
	test("is there from the start, and comes to a pack without one", async () => {
		expect(await pictureAfterRun()).toBe(ART);
		await ChallengeSetModel.updateOne(HELLBURG, { $set: { image: "" } });
		expect(await pictureAfterRun()).toBe(ART);
	});

	test("never replaces the one staff chose", async () => {
		expect(await pictureAfterRun()).toBe(ART);
		await ChallengeSetModel.updateOne(HELLBURG, { $set: { image: STAFF } });
		expect(await pictureAfterRun()).toBe(STAFF);
	});
});
