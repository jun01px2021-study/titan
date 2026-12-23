import { describe, expect, test } from "bun:test";

import { replyChoices } from "./post-options-model";

const values = (...args: Parameters<typeof replyChoices>) =>
	replyChoices(...args).map((choice) => choice.value);

describe("who can reply and quote (#1752)", () => {
	test("friends are always a choice, the guild goes by its name", () => {
		expect(values("Night Shift", "anyone")).toEqual([
			"anyone",
			"followers",
			"following",
			"friends",
			"guild",
			"mentioned",
		]);
		expect(replyChoices("Night Shift", "anyone")).toContainEqual({
			label: "Night Shift members",
			value: "guild",
		});
	});

	test("no guild, no guild choice, unless the post already has it", () => {
		expect(values(null, "friends")).not.toContain("guild");
		expect(replyChoices(null, "guild")).toContainEqual({
			label: "Guild members",
			value: "guild",
		});
	});
});
