import { describe, expect, test } from "bun:test";

import { ENOUGH_LOOKS, isWeakDevice, verdictOf } from "@/lib/slow-device";

const GOOD = {
	cores: 8,
	memory: 8,
	renderer: "ANGLE (NVIDIA GeForce RTX 3060)",
	saveData: false,
};

describe("a weak device", () => {
	test("few cores, little memory, data saver or no graphics card", () => {
		expect(isWeakDevice(GOOD)).toBe(false);
		expect(isWeakDevice({ ...GOOD, cores: 2 })).toBe(true);
		expect(isWeakDevice({ ...GOOD, memory: 2 })).toBe(true);
		expect(isWeakDevice({ ...GOOD, cores: 4, memory: 4 })).toBe(true);
		expect(isWeakDevice({ ...GOOD, saveData: true })).toBe(true);
		expect(isWeakDevice({ ...GOOD, renderer: null })).toBe(true);
		expect(isWeakDevice({ ...GOOD, renderer: "Google SwiftShader" })).toBe(
			true
		);
	});

	test("what a browser doesn't say never counts against the device", () => {
		expect(
			isWeakDevice({
				cores: undefined,
				memory: undefined,
				renderer: "",
				saveData: false,
			})
		).toBe(false);
		// iPhones report 4 cores and no memory.
		expect(isWeakDevice({ ...GOOD, cores: 4, memory: undefined })).toBe(false);
	});
});

describe("a slow page", () => {
	test("is four slow looks in a row, not one stutter", () => {
		expect(verdictOf([])).toBe("look");
		expect(verdictOf([12, 11, 14])).toBe("look");
		expect(verdictOf([12, 11, 60, 14, 12])).toBe("look");
		expect(verdictOf([60, 12, 11, 14, 12])).toBe("slow");
	});

	test("the looking ends on a quick device", () => {
		expect(verdictOf(new Array(ENOUGH_LOOKS).fill(60))).toBe("stop");
	});
});
