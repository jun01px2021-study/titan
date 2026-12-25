import { describe, expect, test } from "bun:test";

import {
	addedText,
	chatAddress,
	initials,
	isGone,
	nameProblem,
	seatsLeft,
	typingDue,
} from "./group-text";

const names = new Map([
	["1", "Ana"],
	["2", "Bo"],
	["3", "Cy"],
	["4", "Di"],
]);

test("chatAddress has the guild chat at its own address", () => {
	expect(chatAddress("guild")).toBe("/messages/guild");
	expect(chatAddress("64b000000000000000000001")).toBe(
		"/messages/group/64b000000000000000000001"
	);
});

test("initials takes the first letters of two words", () => {
	expect(initials("payload  night crew")).toBe("PN");
	expect(initials("Medics")).toBe("M");
	expect(initials("  ")).toBe("?");
});

test("nameProblem ignores the spaces around a name", () => {
	expect(nameProblem(" a ")).toBe("Use at least 2 characters.");
	expect(nameProblem("ab")).toBeNull();
});

test("seatsLeft counts open invites and never goes below zero", () => {
	expect(seatsLeft(3, 2)).toBe(15);
	expect(seatsLeft(20, 1)).toBe(0);
});

describe("addedText", () => {
	test("says who is in, who was asked and who was left out", () => {
		expect(
			addedText({ added: ["1", "2"], invited: ["3"], skipped: ["4"] }, names)
		).toBe(
			"Added Ana and Bo. Cy got an invite and can accept or decline it. Could not add Di."
		);
	});

	test("shortens a long list", () => {
		expect(
			addedText({ added: ["1", "2", "3"], invited: [], skipped: [] }, names)
		).toBe("Added Ana, Bo and Cy.");
		expect(
			addedText(
				{ added: ["1", "2", "3", "4"], invited: [], skipped: [] },
				names
			)
		).toBe("Added Ana, Bo and 2 others.");
	});
});

test("typingDue waits between two signals and ignores an empty box", () => {
	expect(typingDue("hi", 0, 10_000)).toBe(true);
	expect(typingDue("hi", 9000, 10_000)).toBe(false);
	expect(typingDue("  ", 0, 10_000)).toBe(false);
});

test("isGone knows only the answer of a chat you are not in", () => {
	expect(isGone({ code: "CHAT_NOT_FOUND" })).toBe(true);
	expect(isGone({ code: "SILENCED" })).toBe(false);
	expect(isGone(null)).toBe(false);
});
