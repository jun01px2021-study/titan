/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import type { HuntItem, HuntRunView } from "@hype/contracts/hunt";
import { HUNT_RUN_DEFAULTS } from "@hype/contracts/hunt-run";

import {
	addablePrizes,
	movedPrize,
	runDraftOf,
	runInputOf,
	runNumberWrong,
	sameRun,
} from "./run-draft";

const prize = (letter: string): HuntItem => ({
	image: "prize.webp",
	itemId: letter.repeat(24),
	name: `Prize ${letter}`,
	quality: "Iconic",
});
const [A, B, C] = [prize("a"), prize("b"), prize("c")];
const RUN: HuntRunView = {
	...HUNT_RUN_DEFAULTS,
	nextAt: null,
	queue: [A, B],
};

describe("the settings of the hunts", () => {
	test("stored settings go in and out of the form unchanged", () => {
		const input = runInputOf(runDraftOf(RUN));
		expect(input).toEqual({
			...HUNT_RUN_DEFAULTS,
			queue: [A.itemId, B.itemId],
		});
		expect(input && sameRun(input, RUN)).toBe(true);
	});

	test("a switch, a number or the order of the prizes is a change", () => {
		for (const change of [
			{ auto: true },
			{ lengthDays: "14" },
			{ queue: [B, A] },
		]) {
			const input = runInputOf({ ...runDraftOf(RUN), ...change });
			expect(input && sameRun(input, RUN)).toBe(false);
		}
	});

	test.each(["", "6", "91", "1.5", "ten"])("%p days are not taken", (text) => {
		const draft = { ...runDraftOf(RUN), lengthDays: text };
		expect(runNumberWrong(draft, "lengthDays")).toBe(true);
		expect(runInputOf(draft)).toBeNull();
	});

	test("the notice has to come before the card goes back", () => {
		const draft = { ...runDraftOf(RUN), returnDays: "4", warnDays: "4" };
		expect(runNumberWrong(draft, "warnDays")).toBe(true);
		expect(runNumberWrong(draft, "returnDays")).toBe(false);
		expect(runInputOf(draft)).toBeNull();
	});
});

describe("the queue of prizes", () => {
	test("one moves up or down", () => {
		expect(movedPrize([A, B, C], 2, -1)).toEqual([A, C, B]);
		expect(movedPrize([A, B, C], 0, 1)).toEqual([B, A, C]);
	});

	test("offers every free prize that is not in it, once", () => {
		expect(addablePrizes({ queue: [B] }, RUN, [C, B, A])).toEqual([A, C]);
	});
});
