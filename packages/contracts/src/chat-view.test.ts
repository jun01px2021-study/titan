import { describe, expect, test } from "bun:test";

import { CHAT_PREVIEW_MAX } from "./chat-limits";
import { chatPreview, membersLabel, unnamedLabel } from "./chat-view";

const person = { name: "Kiwi" };

describe("who reads a server's chat on the website (#842)", () => {
	test("the button names them only when there are any", () => {
		expect(membersLabel(3, 0)).toBe("Players in this channel: 3");
		expect(membersLabel(3, 2)).toBe(
			"Players in this channel: 3, on the web: 2"
		);
	});

	test("people without a name are a number", () => {
		expect(unnamedLabel({ count: 1, people: [person] })).toBeNull();
		expect(unnamedLabel({ count: 1, people: [] })).toBe("1 person");
		expect(unnamedLabel({ count: 3, people: [person] })).toBe("and 2 more");
	});
});

describe("a message as one line of the channel list (#2036)", () => {
	test("line breaks and runs of spaces are one space", () => {
		expect(chatPreview(" push\n\nthe   cart ")).toBe("push the cart");
	});

	test("a long one is cut with an ellipsis, never inside an emoji", () => {
		const cut = [...chatPreview("\u{1F600}".repeat(300))];
		expect(cut).toHaveLength(CHAT_PREVIEW_MAX);
		expect(cut.at(-1)).toBe("\u2026");
		expect(cut.at(-2)).toBe("\u{1F600}");
	});
});
