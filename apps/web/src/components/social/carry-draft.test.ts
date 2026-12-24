/// <reference types="bun" />
import { expect, test } from "bun:test";

import type { Attachments } from "@/lib/picture-attachments";
import {
	createDraftSession,
	type DraftSession,
	type DraftWords,
	NO_WORDS,
} from "@/lib/post-draft-session";
import { carryDraft, onlyText } from "./carry-draft";

const THREAD = {
	locked: false,
	pinned: false,
	poll: null,
	tagIds: [],
	title: "",
};

const NO_PICTURES = {
	clear: () => undefined,
	get: () => [],
	send: () => [],
	subscribe: () => () => undefined,
} as unknown as Attachments;

const draft = (words: Partial<DraftWords> = {}): DraftSession =>
	createDraftSession(
		{
			remove: () => Promise.resolve(),
			save: () => Promise.resolve({ updatedAt: "" }),
			// Never in this test.
			saveAfterMs: 1_000_000,
		},
		{
			base: "",
			box: "home",
			guestbook: null,
			id: "a",
			kind: "post",
			pictures: NO_PICTURES,
			saved: true,
			words: { ...NO_WORDS, ...words },
		}
	);

test("only a draft with nothing but text may move", () => {
	expect(onlyText({ text: "Hi", thread: null }, 0)).toBe(true);
	expect(onlyText({ text: "Hi", thread: THREAD }, 0)).toBe(true);
	expect(onlyText({ text: " ", thread: null }, 0)).toBe(false);
	expect(onlyText({ text: "Hi", thread: null }, 1)).toBe(false);
	for (const part of [
		{ title: "A title" },
		{ tagIds: ["a"] },
		{ poll: { length: 0, options: [], question: "Which?" } },
	]) {
		expect(onlyText({ text: "Hi", thread: { ...THREAD, ...part } }, 0)).toBe(
			false
		);
	}
});

test("the text moves to an empty box, and its readers stay chosen", () => {
	const from = draft({ audience: "guild", cardOff: "x", text: "Hi" });
	const to = draft();
	carryDraft(from, to, 10);
	expect(to.words().text).toBe("Hi");
	expect(from.words()).toEqual({ ...NO_WORDS, audience: "guild" });
	from.release();
	to.release();
});

test("a box with words in it, or too long a text, leaves both alone", () => {
	const from = draft({ text: "Hi there" });
	const full = draft({ text: "Mine" });
	carryDraft(from, full, 10);
	expect(full.words().text).toBe("Mine");
	const empty = draft();
	carryDraft(from, empty, 3);
	expect(empty.words().text).toBe("");
	expect(from.words().text).toBe("Hi there");
	for (const session of [from, full, empty]) {
		session.release();
	}
});
