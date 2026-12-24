/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import type { MediaUpload } from "@hype/contracts/media-uploads";
import type { PostDraft, PostDraftInput } from "@hype/contracts/post-drafts";

import { createAttachments } from "@/lib/picture-attachments";
import {
	createDraftSession,
	type DraftWords,
	draftLine,
	NO_WORDS,
} from "@/lib/post-draft-session";

const A = "https://media.example.com/a.webp";
const settle = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));
/** Waits for something the session does by itself, however busy the machine is. */
const until = async (done: () => boolean) => {
	for (let tries = 0; tries < 200 && !done(); tries += 1) {
		// biome-ignore lint/performance/noAwaitInLoops: looks again after a moment
		await settle(5);
	}
};
const says = (text: string) => ({ ...NO_WORDS, text });

/** A session on an account that keeps what it is sent. */
function setup({
	pictures = [] as string[],
	saved = false as boolean | null,
	text = "",
	words = says(text) as DraftWords,
} = {}) {
	const account = new Map<string, PostDraftInput>();
	const calls: string[] = [];
	const uploads: ((url: string) => void)[] = [];
	const deleted: string[] = [];
	/** What this browser remembers: a draft, or that it is gone. */
	const here = new Map<string, PostDraft | "deleted" | "posted">();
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
			copies: {
				forget: (id) => here.delete(id),
				gone: (id, posted) => here.set(id, posted ? "posted" : "deleted"),
				keep: (draft) => here.set(draft.id, draft),
			},
			remove: async (id, posted) => {
				await answer(posted ? "posted" : "remove");
				account.delete(id);
			},
			save: async (id, body) => {
				await answer(`save ${body.text}`);
				account.set(id, body);
				return { updatedAt: `save ${calls.length}` };
			},
			saveAfterMs: 5,
		},
		{
			base: "",
			box: "home",
			guestbook: null,
			id: "one",
			kind: "post",
			pictures: store,
			saved,
			words,
		}
	);
	const pick = () =>
		store.add([new File(["x"], "a.png", { type: "image/png" })]);
	return {
		account,
		calls,
		deleted,
		here,
		pick,
		server,
		session,
		store,
		uploads,
	};
}

describe("a draft of a post", () => {
	test("saves itself a moment after a change, once", async () => {
		const { calls, session } = setup();
		session.write(says("Hel"));
		session.write(says("Hello"));
		expect(session.unsaved()).toBe(true);
		await until(() => !session.unsaved());
		expect(session.unsaved()).toBe(false);
		await settle(20);
		expect(calls).toEqual(["save Hello"]);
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
		await until(() => !session.unsaved());
		expect(account.get("one")?.pictures).toEqual([A]);
		expect(session.unsaved()).toBe(false);
	});

	test("leaving the page sends what is not saved, once", async () => {
		const { calls, session } = setup();
		session.write(says("Hello"));
		session.leave();
		session.leave();
		await until(() => !session.unsaved());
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
		await until(() => !session.unsaved());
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
		await until(() => !session.unsaved());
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
		await until(() => !session.unsaved());
		session.release();
		await settle(20);
		expect(calls).toEqual(["save "]);
		expect(deleted).toEqual([]);
	});

	test("the box and its editor change it a part at a time", async () => {
		const { account, session } = setup();
		let heard = 0;
		const stop = session.subscribe(() => {
			heard += 1;
		});
		session.edit({ text: "Hello" });
		session.edit({ replyAudience: "friends" });
		stop();
		session.edit({ text: "Hello!" });
		expect(heard).toBe(2);
		await until(() => !session.unsaved());
		expect(account.get("one")).toMatchObject({
			box: "home",
			kind: "post",
			replyAudience: "friends",
			text: "Hello!",
		});
	});

	test("moved to the list, it is saved without its box", async () => {
		const { account, session } = setup({ saved: true, text: "Hello" });
		session.move(null);
		expect(await session.save()).toBe(true);
		expect(account.get("one")?.box).toBeNull();
	});

	test("the name the Reply button puts in is no draft yet", async () => {
		const { calls, session } = setup();
		const name = "@[Ann](/u/76561198000000001) ";
		session.edit({ replyTo: "comment", text: name });
		await settle(20);
		expect(calls).toEqual([]);
		session.edit({ text: `${name}yes` });
		await until(() => !session.unsaved());
		expect(calls).toEqual([`save ${name}yes`]);
	});
});

describe("what this browser remembers", () => {
	test("text that could not be saved, until the account has it", async () => {
		const { here, server, session } = setup();
		server.down = true;
		session.write(says("Hello"));
		await session.save();
		expect(here.get("one")).toMatchObject({ text: "Hello", updatedAt: "" });
		server.down = false;
		expect(await session.save()).toBe(true);
		expect(here.size).toBe(0);
		expect(session.base()).toBe("save 2");
	});

	test("text typed right before the page is left", async () => {
		const { here, server, session } = setup();
		server.slow = 5;
		session.write(says("One"));
		session.save();
		session.write(says("One two"));
		session.leave();
		expect(here.get("one")).toMatchObject({ text: "One two" });
		await until(() => here.size === 0 && !session.unsaved());
		expect(here.size).toBe(0);
		expect(session.unsaved()).toBe(false);
	});

	test("a copy from here is sent to the account by itself", async () => {
		const { account, session } = setup({ saved: null, text: "Hello" });
		expect(session.unsaved()).toBe(true);
		await until(() => !session.unsaved());
		expect(account.get("one")?.text).toBe("Hello");
	});

	test("that it was posted, when the account cannot be told", async () => {
		const { here, server, session } = setup({ saved: true, text: "Hello" });
		server.down = true;
		session.sending(true);
		await session.posted().catch(() => undefined);
		expect(here.get("one")).toBe("posted");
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
