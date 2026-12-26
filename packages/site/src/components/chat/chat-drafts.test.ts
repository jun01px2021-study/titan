/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import {
	draftKey,
	EMPTY_DRAFT,
	readDraft,
	returnDraft,
	writeDraft,
} from "./chat-drafts";

const ana = { steamId: "76561198000000001", text: "@Ana" };
const ben = { steamId: "76561198000000002", text: "@Ben" };

describe("chat drafts", () => {
	test("each chat keeps its own text", () => {
		const one = draftKey("u1", "channel:global");
		const two = draftKey("u1", "channel:hk1");
		writeDraft(one, { players: [ana], text: "hi @Ana" });
		expect(readDraft(two)).toBe(EMPTY_DRAFT);
		writeDraft(two, { players: [], text: "other" });
		expect(readDraft(one)).toEqual({ players: [ana], text: "hi @Ana" });
	});

	test("another account in the same tab does not see it", () => {
		writeDraft(draftKey("u2", "message:1"), { players: [], text: "secret" });
		expect(readDraft(draftKey("u3", "message:1"))).toBe(EMPTY_DRAFT);
		expect(readDraft(draftKey(undefined, "message:1"))).toBe(EMPTY_DRAFT);
	});

	test("an emptied box forgets its picks", () => {
		const key = draftKey("u4", "message:1");
		writeDraft(key, { players: [ana], text: "@Ana" });
		writeDraft(key, { players: [ana], text: "" });
		expect(readDraft(key)).toBe(EMPTY_DRAFT);
	});

	test("a failed message comes back, not over newer text", () => {
		const key = draftKey("u5", "message:1");
		returnDraft(key, { players: [ana], text: "hi @Ana" });
		expect(readDraft(key)).toEqual({ players: [ana], text: "hi @Ana" });
		writeDraft(key, { players: [ben], text: "hi @Ben" });
		returnDraft(key, { players: [ana], text: "hi @Ana" });
		expect(readDraft(key)).toEqual({ players: [ana, ben], text: "hi @Ben" });
	});
});
