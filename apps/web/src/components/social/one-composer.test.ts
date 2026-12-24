/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";

const COMPONENTS = new URL("../", import.meta.url);

/** The forum's threads and replies: the same card around its own editor. */
const OWN_EDITOR = ["forum/new-thread-box.tsx", "forum/reply-composer.tsx"];

const read = (path: string) => readFileSync(new URL(path, COMPONENTS), "utf8");

const SHARED = new URL(
	"../../../../packages/site/src/components/social/",
	COMPONENTS
);
const shared = (path: string) => readFileSync(new URL(path, SHARED), "utf8");

test("a new post and an edited one share one composer (#1574)", () => {
	for (const path of ["composer.tsx", "edit-post-dialog.tsx"]) {
		expect(shared(path)).toContain("<ComposerCard");
		expect(shared(path)).not.toContain("<MarkdownEditor");
	}
	expect(read("social/post-detail.tsx")).not.toContain("<MarkdownEditor");
});

test("editing a comment opens the box it was written in (#1574)", () => {
	expect(shared("comment-edit-dialog.tsx")).toContain("<CommentComposerCard");
	expect(shared("comment-edit-dialog.tsx")).not.toContain("<MarkdownEditor");
});

test("a thread from Home is the New Thread page's draft (#529)", () => {
	expect(read("social/timeline.tsx")).toContain("composer={HomeComposer}");
	for (const path of ["forum/new-thread-box.tsx", "forum/thread-form.tsx"]) {
		expect(read(path)).toContain("useNewThread(");
		expect(read(path)).toContain("useSaveThread(");
		expect(read(path)).toContain("<TagSelect");
	}
});

describe("comment boxes (#1365)", () => {
	test("no thread builds its own: they share one card", () => {
		const own = readdirSync(COMPONENTS, { recursive: true })
			.map((path) => String(path).replaceAll("\\", "/"))
			.filter((path) => path.endsWith(".tsx"))
			.filter((path) => read(path).includes("social/comment-box"))
			.sort();
		expect(own).toEqual(OWN_EDITOR);
	});

	test("trades, events and Workshop have the thread of a page (#1636)", () => {
		for (const path of [
			"events/event-detail.tsx",
			"tf2/outpost/trade-row.tsx",
			"workshop/submission-detail.tsx",
			"workshop/vote-detail.tsx",
		]) {
			expect(read(path)).toContain("<PageThread");
		}
	});

	test("a guestbook has the feed's composer (#1552)", () => {
		expect(read("social/profile-wall.tsx")).toContain("<BoxComposer");
		expect(shared("box-composer.tsx")).toContain("<Composer");
	});

	test("a giveaway shows its feed post's thread", () => {
		expect(read("casino/giveaway-detail.tsx")).toContain("<Comments");
	});
});
