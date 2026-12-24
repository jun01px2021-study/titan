import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";

import { CommentAuthorTag } from "@/components/social/author-marks";

const TAGS = /<[^>]+>/gu;
const tag = (comment: { byHost?: boolean; byPostAuthor: boolean }) =>
	renderToStaticMarkup(<CommentAuthorTag comment={comment} />);
const words = (html: string) => html.replace(TAGS, "");

describe("the tag beside the name on a comment (#400)", () => {
	test("a host of the event is Host, also when they made it", () => {
		expect(words(tag({ byHost: true, byPostAuthor: true }))).toBe("Host");
		expect(words(tag({ byHost: true, byPostAuthor: false }))).toBe("Host");
	});

	test("who made the vote or wrote the post is Author", () => {
		expect(words(tag({ byHost: false, byPostAuthor: true }))).toBe("Author");
		// A forum reply comes without the host field.
		expect(words(tag({ byPostAuthor: true }))).toBe("Author");
	});

	test("nobody else has one", () => {
		expect(tag({ byHost: false, byPostAuthor: false })).toBe("");
	});

	test("a long name gives way, the tag does not", () => {
		expect(tag({ byHost: true, byPostAuthor: true })).toContain("shrink-0");
	});

	test("every comment has the site's own name line with the tag", () => {
		const item = readFileSync(
			new URL(
				"../../../../../packages/site/src/components/social/comment-item.tsx",
				import.meta.url
			),
			"utf8"
		);
		expect(item).toContain("<AuthorLine");
		expect(item).toContain("<CommentAuthorTag comment={comment} />");
	});
});
