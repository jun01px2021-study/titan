/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import type { MediaUpload } from "@hype/contracts/media-uploads";
import type { PostDraft, PostDraftInput } from "@hype/contracts/post-drafts";

import {
	type BoxPlace,
	createLiveDrafts,
} from "@/components/social/live-drafts";
import { draftCopies } from "@/lib/draft-copies";
import { createAttachments } from "@/lib/picture-attachments";
import { NO_WORDS } from "@/lib/post-draft-session";

const ME = "ann";
const HOME: BoxPlace = { box: "home", guestbook: null, kind: "post" };
/** Waits in turns of 1 ms: a machine that hangs loses one turn, not all of them. */
const settle = async (turns = 1): Promise<void> => {
	await new Promise((resolve) => setTimeout(resolve, 1));
	if (turns > 1) {
		await settle(turns - 1);
	}
};

/** An account and a browser; `open()` is a new page of the same browser. */
function setup() {
	const account = new Map<string, PostDraft>();
	const kept = new Map<string, string>();
	const server: { down: boolean } = { down: false };
	let clock = 0;
	let ids = 0;
	const answer = async () => {
		await settle();
		if (server.down) {
			throw new Error("The server is away.");
		}
	};
	const saved = (id: string, body: PostDraftInput): PostDraft => {
		clock += 1;
		return {
			...NO_WORDS,
			...body,
			box: body.box ?? null,
			guestbook: null,
			id,
			kind: body.kind ?? "post",
			replyTo: body.replyTo ?? null,
			thread: body.thread ?? null,
			updatedAt: new Date(Date.UTC(2020, 0, 1, 0, clock)).toISOString(),
		};
	};
	const open = () =>
		createLiveDrafts({
			copiesOf: (userId) =>
				draftCopies(userId, () => ({
					getItem: (key) => kept.get(key) ?? null,
					key: (index) => [...kept.keys()][index] ?? null,
					length: kept.size,
					removeItem: (key) => kept.delete(key),
					setItem: (key, value) => kept.set(key, value),
				})),
			listen: () => undefined,
			newId: () => {
				ids += 1;
				return `draft ${ids}`;
			},
			pictures: (urls) =>
				createAttachments(
					{
						errorText: () => "",
						preview: (file) => file.name,
						release: () => undefined,
						remove: () => Promise.resolve(),
						upload: () => new Promise<MediaUpload>(() => undefined),
					},
					urls
				),
			remove: async (id) => {
				await answer();
				account.delete(id);
			},
			save: async (id, body) => {
				await answer();
				const draft = saved(id, body);
				account.set(id, draft);
				return draft;
			},
			saveAfterMs: 5,
		});
	const texts = () => [...account.values()].map(({ text }) => text);
	return { account, items: () => [...account.values()], open, server, texts };
}

describe("the draft of a box", () => {
	test("is back in the same box on the next page", async () => {
		const { items, open } = setup();
		const before = open();
		before.inBox(ME, HOME).session.edit({ text: "Hello" });
		await settle(20);

		const after = open();
		const empty = after.inBox(ME, HOME);
		expect(empty.session.words().text).toBe("");
		after.offer(ME, "home", items());
		const shown = after.inBox(ME, HOME);
		expect(shown.session.words().text).toBe("Hello");
		expect(shown.turn).toBe(empty.turn + 1);
		// Another box does not get it.
		const other = { ...HOME, box: "comments:one" };
		after.inBox(ME, other);
		after.offer(ME, other.box, items());
		expect(after.inBox(ME, other).session.words().text).toBe("");
	});

	test("comes back without the server, and is saved later", async () => {
		const { items, open, server, texts } = setup();
		server.down = true;
		const before = open();
		before.inBox(ME, HOME).session.edit({ text: "Offline" });
		before.leave();
		await settle(20);

		const after = open();
		after.inBox(ME, HOME);
		after.offer(ME, "home", null);
		expect(after.inBox(ME, HOME).session.words().text).toBe("Offline");
		server.down = false;
		await settle(20);
		expect(texts()).toEqual(["Offline"]);
		after.offer(ME, "home", items());
		expect(after.inBox(ME, HOME).session.words().text).toBe("Offline");
	});

	test("never replaces what is being written", async () => {
		const { items, open } = setup();
		open().inBox(ME, HOME).session.edit({ text: "Yesterday" });
		await settle(20);
		const page = open();
		page.inBox(ME, HOME).session.edit({ text: "Today" });
		page.offer(ME, "home", items());
		expect(page.inBox(ME, HOME).session.words().text).toBe("Today");
	});

	test("is only for its writer", async () => {
		const { open } = setup();
		const page = open();
		page.inBox(ME, HOME).session.edit({ text: "Mine" });
		expect(page.inBox("bob", HOME).session.words().text).toBe("");
		page.offer("bob", "home", null);
		expect(page.inBox("bob", HOME).session.words().text).toBe("");
		await settle(20);
	});
});

describe("sending from a box", () => {
	test("empties it at once, and a refused text comes back", async () => {
		const { open, texts } = setup();
		const page = open();
		const { session } = page.inBox(ME, HOME);
		session.edit({ text: "Hello" });
		session.sending(true);
		page.fresh(session);
		expect(page.inBox(ME, HOME).session.words().text).toBe("");
		session.sending(false);
		page.putBack(session);
		expect(page.inBox(ME, HOME).session).toBe(session);
		await settle(20);
		expect(texts()).toEqual(["Hello"]);
	});

	test("a posted text is gone, also on the next page", async () => {
		const { items, open, texts } = setup();
		const page = open();
		const { session } = page.inBox(ME, HOME);
		session.edit({ text: "Hello" });
		await settle(20);
		const old = items();
		session.sending(true);
		page.fresh(session);
		await session.posted();
		expect(texts()).toEqual([]);
		// A list that was asked for before that does not bring it back.
		page.offer(ME, "home", old);
		expect(page.inBox(ME, HOME).session.words().text).toBe("");
	});
});

describe("the list of drafts", () => {
	test("Save draft moves it there and empties the box", async () => {
		const { account, items, open } = setup();
		const page = open();
		const { session } = page.inBox(ME, HOME);
		session.edit({ text: "Later" });
		expect(await page.shelve(session)).toBe(true);
		expect(page.inBox(ME, HOME).session.words().text).toBe("");
		expect(account.get(session.id)?.box).toBeNull();
		const listed = page.listed(ME, "post", items());
		expect(listed.map(({ text }) => text)).toEqual(["Later"]);
		expect(page.listed(ME, "thread", [])).toEqual([]);
	});

	test("a draft that cannot be saved stays in its box", async () => {
		const { open, server } = setup();
		server.down = true;
		const page = open();
		const { session } = page.inBox(ME, HOME);
		session.edit({ text: "Later" });
		expect(await page.shelve(session)).toBe(false);
		expect(page.inBox(ME, HOME).session).toBe(session);
		expect(session.box()).toBe("home");
		session.release();
	});

	test("one opened in a box keeps what was written there", async () => {
		const { items, open, texts } = setup();
		const page = open();
		const first = page.inBox(ME, HOME).session;
		first.edit({ text: "First" });
		await page.shelve(first);
		page.inBox(ME, HOME).session.edit({ text: "Second" });
		await page.saveAll();
		const [draft] = page
			.listed(ME, "post", items())
			.filter(({ text }) => text === "First");
		expect(draft).toBeDefined();
		if (draft) {
			page.openInBox(ME, "home", draft);
		}
		expect(page.inBox(ME, HOME).session.words().text).toBe("First");
		await page.saveAll();
		expect(texts().sort()).toEqual(["First", "Second"]);
		const boxes = items().map(({ box, text }) => [text, box]);
		expect(boxes.sort()).toEqual([
			["First", "home"],
			["Second", null],
		]);
	});

	test("deleted, it leaves the box, and stays when that fails", async () => {
		const { open, server, texts } = setup();
		const page = open();
		const { session } = page.inBox(ME, HOME);
		session.edit({ text: "Hello" });
		await settle(20);
		server.down = true;
		await expect(page.deleteDraft(ME, session.id)).rejects.toThrow();
		expect(texts()).toEqual(["Hello"]);
		server.down = false;
		await page.deleteDraft(ME, session.id);
		expect(texts()).toEqual([]);
		expect(page.inBox(ME, HOME).session.words().text).toBe("");
	});
});
