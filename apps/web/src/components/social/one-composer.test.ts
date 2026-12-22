/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";

const COMPONENTS = new URL("../", import.meta.url);

/** The forum's replies: the same card around the forum's own editor. */
const OWN_EDITOR = ["forum/reply-composer.tsx"];

const read = (path: string) => readFileSync(new URL(path, COMPONENTS), "utf8");

describe("comment boxes (#1365)", () => {
	test("no thread builds its own: they share CommentComposer", () => {
		const own = readdirSync(COMPONENTS, { recursive: true })
			.map((path) => String(path).replaceAll("\\", "/"))
			.filter((path) => path.endsWith(".tsx"))
			.filter((path) => read(path).includes("social/comment-box"));
		expect(own).toEqual(OWN_EDITOR);
	});

	test("trades, events, Workshop and profile walls use it", () => {
		for (const path of [
			"events/comments.tsx",
			"social/profile-wall.tsx",
			"tf2/outpost/trade-thread.tsx",
			"workshop/client.tsx",
		]) {
			expect(read(path)).toContain("<CommentComposer");
		}
	});

	test("a giveaway shows its feed post's thread", () => {
		expect(read("casino/giveaway-detail.tsx")).toContain("<Comments");
	});
});
