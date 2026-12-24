import { describe, expect, test } from "bun:test";

import { membersLabel, unnamedLabel } from "./chat-view";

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
