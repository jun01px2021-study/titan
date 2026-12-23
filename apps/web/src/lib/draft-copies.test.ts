/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import type { PostDraft } from "@hype/contracts/post-drafts";

import {
	type DraftStorage,
	draftCopies,
	type KeptHere,
	mergeDrafts,
} from "@/lib/draft-copies";
import { NO_WORDS } from "@/lib/post-draft-session";

const at = (minute: number) => new Date(Date.UTC(2026, 0, 1, 12, minute));
const draft = (id: string, text: string, minute?: number): PostDraft => ({
	...NO_WORDS,
	box: "home",
	guestbook: null,
	id,
	kind: "post",
	pictures: [],
	text,
	updatedAt: minute === undefined ? "" : at(minute).toISOString(),
});

function memory(): DraftStorage {
	const kept = new Map<string, string>();
	return {
		getItem: (key) => kept.get(key) ?? null,
		key: (index) => [...kept.keys()][index] ?? null,
		get length() {
			return kept.size;
		},
		removeItem: (key) => {
			kept.delete(key);
		},
		setItem: (key, value) => {
			kept.set(key, value);
		},
	};
}

describe("the copies of one browser", () => {
	test("are there after a reload, for their writer only", () => {
		const storage = memory();
		const mine = draftCopies("ann", () => storage);
		mine.keep(draft("one", "Hello"));
		mine.gone("two", true);
		mine.gone("three", false);
		const again = draftCopies("ann", () => storage).read();
		expect(again.copies.map((copy) => copy.draft.text)).toEqual(["Hello"]);
		expect([...again.gone]).toEqual([
			["two", "posted"],
			["three", "deleted"],
		]);
		const other = draftCopies("bob", () => storage).read();
		expect(other.copies.length + other.gone.size).toBe(0);
		mine.forget("one");
		expect(mine.read().copies).toEqual([]);
	});

	test("do without a storage that is off, full or broken", () => {
		const off = draftCopies("ann", () => null);
		off.keep(draft("one", "Hello"));
		off.forget("one");
		expect(off.read().copies).toEqual([]);
		const full = draftCopies("ann", () => ({
			...memory(),
			setItem: () => {
				throw new Error("Full");
			},
		}));
		expect(() => full.keep(draft("one", "Hello"))).not.toThrow();
		const storage = memory();
		storage.setItem("titan:draft:ann:one", "{half");
		expect(draftCopies("ann", () => storage).read().copies).toEqual([]);
	});
});

describe("the account's drafts with those of this browser", () => {
	const here = (
		copies: [PostDraft, number][],
		gone: [string, "deleted" | "posted"][] = []
	): KeptHere => ({
		copies: copies.map(([copy, minute]) => ({
			at: at(minute).getTime(),
			draft: copy,
		})),
		gone: new Map(gone),
	});
	const all = () => true;

	test("what was typed last wins", () => {
		const { drafts, stale } = mergeDrafts(
			[draft("one", "Old", 1), draft("two", "From the phone", 9)],
			here([
				[draft("one", "New", 1), 5],
				[draft("two", "Before that", 2), 3],
			]),
			all
		);
		expect(drafts.map(({ local, text }) => [text, local])).toEqual([
			["From the phone", false],
			["New", true],
		]);
		expect(stale).toEqual(["two"]);
	});

	test("one the account never had is kept, one deleted elsewhere is not", () => {
		const { drafts, stale } = mergeDrafts(
			[],
			here([
				[draft("one", "Never saved"), 5],
				[draft("two", "Deleted on the phone", 2), 3],
			]),
			all
		);
		expect(drafts.map(({ text }) => text)).toEqual(["Never saved"]);
		expect(stale).toEqual(["two"]);
	});

	test("posted or deleted a moment ago, it does not come back", () => {
		const { drafts } = mergeDrafts(
			[draft("one", "Posted", 1), draft("two", "Waiting", 2)],
			here([], [["one", "posted"]]),
			all
		);
		expect(drafts.map(({ id }) => id)).toEqual(["two"]);
	});

	test("without an answer the copies are all there is", () => {
		const { drafts, stale } = mergeDrafts(
			null,
			here([
				[draft("one", "Saved before", 1), 5],
				[{ ...draft("two", "Elsewhere"), box: "forum:x" }, 6],
			]),
			({ box }) => box === "home"
		);
		expect(drafts.map(({ text }) => text)).toEqual(["Saved before"]);
		expect(stale).toEqual([]);
	});
});
