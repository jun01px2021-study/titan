// The website's texts of the Machine Attacks steps (#1741): a step that still
// has its old text gets the catalogue's new one, a text of staff stays.
import { beforeEach, describe, expect, test } from "bun:test";

import { ChallengeModel } from "@hype/db";

import { ensureMvmPacks } from "../../challenges/mvm-packs";
import { MVM_SETS } from "../../challenges/mvm-packs-data";
import { OLD_STEP_TEXTS } from "../../challenges/mvm-packs-old-texts";
import { seedStore, setupSuite } from "./challenges-contracts.fixtures";

setupSuite();
beforeEach(async () => {
	await seedStore();
});

const everything = () => true;

const stepOf = async (stepKey: string) => {
	const step = await ChallengeModel.findOne({ stepKey }).lean();
	if (!step) {
		throw new Error(`no step ${stepKey}`);
	}
	return step;
};

describe("the texts of the packs", () => {
	test("a step with its old text gets the new one, a text of staff stays (#1741)", async () => {
		await ensureMvmPacks(new Date(), everything);
		const [old, staff] = ["ma/ep1/bare_knuckle_boss", "ma/ep1/blade_bearers"];
		const { description } = await stepOf(old);
		const write = (stepKey: string, text?: string) =>
			ChallengeModel.updateOne({ stepKey }, { $set: { description: text } });
		await write(old, OLD_STEP_TEXTS.get(old));
		await write(staff, "Words of staff.");

		const out = await ensureMvmPacks(new Date(), everything);
		expect(out.renewedTexts).toBe(1);
		expect((await stepOf(old)).description).toBe(description);
		expect((await stepOf(staff)).description).toBe("Words of staff.");
		expect((await ensureMvmPacks(new Date(), everything)).renewedTexts).toBe(0);
	});

	test("every replaced text belongs to a step and differs from its text now", () => {
		const now = new Map(
			MVM_SETS.flatMap((s) => s.steps).map((s) => [s.key, s.description])
		);
		for (const [key, text] of OLD_STEP_TEXTS) {
			expect(now.get(key)).toBeString();
			expect(now.get(key)).not.toBe(text);
		}
	});

	test("steps that share a rewritten text are all replaced", () => {
		const steps = MVM_SETS.flatMap((s) => s.steps);
		const rewritten = new Set(
			steps.filter((s) => OLD_STEP_TEXTS.has(s.key)).map((s) => s.description)
		);
		const missed = steps.filter(
			(s) => rewritten.has(s.description) && !OLD_STEP_TEXTS.has(s.key)
		);
		expect(missed.map((s) => s.key)).toEqual([]);
	});
});
