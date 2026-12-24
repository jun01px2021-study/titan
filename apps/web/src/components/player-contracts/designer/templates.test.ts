/// <reference types="bun" />

import { describe, expect, test } from "bun:test";
import { playerContractCreateSchema } from "@hype/contracts/player-contracts";

import { receipt } from "./cost";
import { draftProblems, fitTargets, toInput } from "./draft";
import { CONTRACT_TEMPLATES, openTemplates } from "./templates";

const module = (code: string) => ({
	class: "count" as const,
	code,
	description: "",
	gamemodes: [],
	label: code,
});

describe("CONTRACT_TEMPLATES", () => {
	test("ids are unique", () => {
		const ids = CONTRACT_TEMPLATES.map((t) => t.id);
		expect(new Set(ids).size).toBe(ids.length);
	});

	for (const { draft, id } of CONTRACT_TEMPLATES) {
		test(`${id} can be posted as it is`, () => {
			expect(draftProblems(draft)).toEqual([]);
			expect(receipt(draft, 100_000_000, 0).ok).toBe(true);
			expect(playerContractCreateSchema.safeParse(toInput(draft)).success).toBe(
				true
			);
			// No pick the task's classes or objective cannot use.
			expect(draft.tasks.map(fitTargets)).toEqual(draft.tasks);
		});
	}
});

describe("openTemplates", () => {
	test("offers a template only when all its objectives are open", () => {
		const ids = openTemplates([module("kill")]).map((t) => t.id);
		expect(ids).toContain("frag-night");
		expect(ids).not.toContain("inside-job");
		expect(openTemplates([])).toEqual([]);
	});
});
