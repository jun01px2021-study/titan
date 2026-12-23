/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import type { MediaUpload } from "@hype/contracts/media-uploads";
import type { PostDraftInput } from "@hype/contracts/post-drafts";

import { createAttachments } from "@/lib/picture-attachments";
import {
	createDraftSession,
	draftLine,
	NO_WORDS,
} from "@/lib/post-draft-session";

const A = "https://media.example.com/a.webp";
const settle = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));
const says = (text: string) => ({ ...NO_WORDS, text });

/** A session on an account that keeps what it is sent. */
function setup({ pictures = [] as string[], saved = false, text = "" } = {}) {
	const account = new Map<string, PostDraftInput>();
	const calls: string[] = [];
	const uploads: ((url: string) => void)[] = [];
	const deleted: string[] = [];
	const server: { down: boolean; slow: number } = { down: false, slow: 0 };
	const answer = async (call: string) => {
		calls.push(call);
		await settle(server.slow);
		if (server.down) {
			throw new Error("The server is away.");
		}
	};
	const store = createAttachments(
		{
			errorText: () => "",
			preview: (file) => file.name,
			release: () => undefined,
			remove: (id) => {
				deleted.push(id);
				return Promise.resolve();
			},
			upload: () =>
				new Promise<MediaUpload>((resolve) => {
					uploads.push((url) => resolve({ id: url, url } as MediaUpload));
				}),
		},
		pictures
	);
	const session = createDraftSession(
		{
			remove: async (id, posted) => {
				await answer(posted ? "posted" : "remove");
				account.delete(id);
			},
			save: async (id, body) => {
				await answer(`save ${body.text}`);
				account.set(id, body);
			},
			saveAfterMs: 5,
		},
		{
			guestbook: null,
			id: "one",
			pictures: store,
			saved,
			words: says(text),
		}
	);
	const pick = () =>
		store.add([new File(["x"], "a.png", { type: "image/png" })]);
	return { account, calls, deleted, pick, server, session, store, uploads };
}

describe("a draft of a post", () => {
	test("saves itself a moment after a change, once", async () => {
		const { calls, session } = setup();
		session.write(says("Hel"));
		session.write(says("Hello"));
		expect(session.unsaved()).toBe(true);
		await settle(20);
		expect(calls).toEqual(["save Hello"]);
		expect(session.unsaved()).toBe(false);
	});

	test("an empty window saves nothing, one from the list saves only changes", async () => {
		const empty = setup();
		expect(await empty.session.save()).toBe(true);
		empty.session.leave();
		const opened = setup({ pictures: [A], saved: true, text: "Hello" });
		opened.session.write(says("Hello"));
		expect(await opened.session.save()).toBe(true);
		expect(opened.session.state().changed).toBe(false);
		expect([...empty.calls, ...opened.calls]).toEqual([]);
	});

	test("what is typed during a save is saved after it", async () => {
		const { account, server, session } = setup();
		server.slow = 5;
		session.write(says("One"));
		const saving = session.save();
		session.write(says("One two"));
		expect(await saving).toBe(true);
		expect(account.get("one")?.text).toBe("One two");
	});

	test("emptied, it is no draft any more", async () => {
		const { account, session } = setup({ saved: true, text: "Hello" });
		account.set("one", {
			cardOff: null,
			guestbookSteamId: null,
			pictures: [],
			text: "Hello",
		});
		session.write(says(" "));
		await session.save();
		expect(account.size).toBe(0);
	});

	test("a picture that is up after the window closed is in it", async () => {
		const { account, pick, session, uploads } = setup();
		pick();
		expect(await session.save()).toBe(true);
		expect(session.uploading()).toBe(true);
		expect(session.unsaved()).toBe(true);
		uploads[0]?.(A);
		await settle(20);
		expect(account.get("one")?.pictures).toEqual([A]);
		expect(session.unsaved()).toBe(false);
	});

	test("leaving the page sends what is not saved, once", async () => {
		const { calls, session } = setup();
		session.write(says("Hello"));
		session.leave();
		session.leave();
		await settle(20);
		expect(calls).toEqual(["save Hello"]);
	});

	test("a failed save says so, and the next change tries again", async () => {
		const { account, server, session } = setup();
		server.down = true;
		session.write(says("Hello"));
		expect(await session.save()).toBe(false);
		expect(session.problem()).toBeInstanceOf(Error);
		expect(session.unsaved()).toBe(true);
		server.down = false;
		session.write(says("Hello!"));
		await settle(20);
		expect(account.get("one")?.text).toBe("Hello!");
		expect(session.problem()).toBeNull();
	});

	test("posted, the draft goes and its pictures stay", async () => {
		const { calls, deleted, session, store } = setup({
			pictures: [A],
			saved: true,
			text: "Hello",
		});
		session.sending(true);
		session.leave();
		await session.posted();
		store.posted(store.get());
		session.write(NO_WORDS);
		await settle(20);
		expect(calls).toEqual(["posted"]);
		expect(deleted).toEqual([]);
		expect(session.taken()).toBe(true);
	});

	test("a post that never was a draft has none to delete", async () => {
		const { calls, session } = setup();
		session.write(says("Hello"));
		session.sending(true);
		await session.posted();
		await settle(20);
		expect(calls).toEqual([]);
	});

	test("a refused post is a draft again", async () => {
		const { account, session } = setup();
		session.write(says("Hello"));
		session.sending(true);
		expect(session.taken()).toBe(true);
		session.sending(false);
		await settle(20);
		expect(account.get("one")?.text).toBe("Hello");
	});

	test("deleted in the list, it does not come back", async () => {
		const { account, server, session } = setup();
		server.slow = 5;
		session.write(says("Hello"));
		session.save();
		await session.drop();
		session.write(says("Hello again"));
		await settle(20);
		expect(account.size).toBe(0);
	});

	test("put away, its uploaded pictures stay", async () => {
		const { calls, deleted, pick, session, uploads } = setup();
		pick();
		uploads[0]?.(A);
		await settle(20);
		session.release();
		await settle(20);
		expect(calls).toEqual(["save "]);
		expect(deleted).toEqual([]);
	});
});

test("a draft's line in the list has its words, not its marks", () => {
	expect(
		draftLine(
			"## News\n\n**Hi** @[Ann](/u/76561198000000001), see [this](https://a.b)\n\n![](https://a.b/c.png)"
		)
	).toBe("News Hi @Ann, see this");
	expect(draftLine("- one\n- two\n> 3 * 4")).toBe("one two 3 4");
	expect(draftLine("![](https://a.b/c.png)")).toBe("");
});
