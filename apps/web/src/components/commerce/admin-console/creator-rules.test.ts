import { describe, expect, test } from "bun:test";

import { creatorCodeProblem, creatorNumbers } from "./creator-rules";

describe("creatorNumbers", () => {
	test("a percent and dollars become the numbers of the code", () => {
		expect(creatorNumbers({ month: "12.50", percent: "5" })).toEqual({
			numbers: { monthMaxCents: 1250, percent: 5 },
		});
		expect(creatorNumbers({ month: "$1,000", percent: "10" })).toEqual({
			numbers: { monthMaxCents: 100_000, percent: 10 },
		});
	});

	test("empty, zero, a part of a percent and more than the cap are refused", () => {
		for (const input of [
			{ month: "", percent: "5" },
			{ month: "10", percent: "" },
			{ month: "0", percent: "5" },
			{ month: "10", percent: "0" },
			{ month: "10", percent: "2.5" },
			{ month: "10", percent: "11" },
			{ month: "1000.01", percent: "5" },
		]) {
			expect(creatorNumbers(input)).toHaveProperty("invalid");
		}
	});
});

test("creatorCodeProblem names the letters a code can have", () => {
	expect(creatorCodeProblem(" Maker_1 ")).toBeNull();
	expect(creatorCodeProblem("ab")).toContain("3 to 24");
	expect(creatorCodeProblem("two words")).not.toBeNull();
});
