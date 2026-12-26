// The Hellburg pack's own picture (#1856): a new pack has it, one made before
// gets it on the next run, and a picture staff chose stays. Every 30 Waves pack
// has a picture of its own too (#2393).
import { beforeEach, describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { ChallengeSetModel } from "@hype/db";

import { ensureMvmPacks } from "../../challenges/mvm-packs";
import { MVM_SETS } from "../../challenges/mvm-packs-data";
import { seedStore, setupSuite } from "./challenges-contracts.fixtures";

setupSuite();
beforeEach(async () => {
	await seedStore();
});

const HELLBURG = { seasonKey: "hellburg-nor_default" };
const ART = "/art/challenges/hellburg.webp";
const STAFF = "/uploads/staff.webp";
const PUBLIC = join(import.meta.dir, "../../../../../web/public");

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

test("each 30 Waves pack has its own picture, with its credit", () => {
	const credits = readFileSync(
		join(PUBLIC, "art/challenges/CREDITS.md"),
		"utf8"
	);
	const packs = MVM_SETS.filter((set) => set.key.startsWith("wave30-"));
	expect(packs.length).toBeGreaterThan(0);
	expect(new Set(packs.map((set) => set.image)).size).toBe(packs.length);
	for (const { image = "", key } of packs) {
		expect([key, existsSync(join(PUBLIC, image))]).toEqual([key, true]);
		expect(credits).toContain(`\`${image.replace("/art/challenges/", "")}\``);
	}
});
