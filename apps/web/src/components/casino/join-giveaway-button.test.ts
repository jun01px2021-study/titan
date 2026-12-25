/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { joinClosed } from "./join-giveaway-button";

const open = { entered: false, entryCount: 3, isHost: false, maxEntries: 0 };

describe("joinClosed", () => {
	test("an open giveaway can be joined, with or without a cap", () => {
		expect(joinClosed(open)).toBeNull();
		expect(joinClosed({ ...open, maxEntries: 4 })).toBeNull();
	});

	test("says why it is closed: own, entered, then full", () => {
		const full = { ...open, maxEntries: 3 };
		expect(joinClosed(full)).toBe("Full");
		expect(joinClosed({ ...full, entered: true })).toBe("Entered");
		expect(joinClosed({ ...full, isHost: true })).toBe("Your giveaway");
	});

	test("a list read without the viewer can be joined", () => {
		expect(joinClosed({ entryCount: 0, maxEntries: 0 })).toBeNull();
	});
});
