import { expect, test } from "bun:test";

import { contractWords } from "./law-words";

test("contractWords: a stored quest goal reads as daily contracts", () => {
	expect(contractWords("Complete Quests")).toBe("Complete daily contracts");
	expect(contractWords("Complete Quests: 3 quests")).toBe(
		"Complete 3 daily contracts"
	);
	expect(contractWords("Complete Quests: 1 quest")).toBe(
		"Complete 1 daily contract"
	);
});

test("contractWords: stored challenge and job texts read as contracts", () => {
	expect(contractWords("Weekly Challenges")).toBe("Weekly Contracts");
	expect(contractWords("24 Hour Challenges")).toBe("24 Hour Contracts");
	expect(contractWords("Finish Jobs")).toBe("Finish contracts");
	expect(
		contractWords(
			"WELCOME TO THE TUTORIAL LEVEL\r\nComplete all of the objectives for this job\r\nto earn your rewards, hippy!"
		)
	).toContain("for this contract\r\n");
});

test("contractWords: every other text stays as it is", () => {
	for (const text of [
		"",
		"Quest for Glory",
		"Complete Quests with a friend",
		"Show up. That is half the job.",
		"Weekly Challenges of Ryu",
	]) {
		expect(contractWords(text)).toBe(text);
	}
});
