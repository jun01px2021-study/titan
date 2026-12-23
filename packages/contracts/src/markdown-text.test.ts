import { describe, expect, test } from "bun:test";

import { markdownText } from "./markdown-text";

describe("markdownText", () => {
	test("pictures go, also one the preview cut in half", () => {
		expect(
			markdownText("New shop design! ![](https://media.titan.tf/a.webp)")
		).toBe("New shop design!");
		expect(markdownText("Look ![](https://media.titan.tf/up..")).toBe("Look");
		expect(markdownText("Look ![a cat..")).toBe("Look");
		expect(markdownText('![x](https://a.tf/b.png "Title")')).toBe("");
	});

	test("links keep their text", () => {
		expect(markdownText("Read [the notes](https://titan.tf/n) now")).toBe(
			"Read the notes now"
		);
		expect(markdownText("Read [the notes](https://tit..")).toBe(
			"Read the notes"
		);
	});

	test("headings, quotes, bullets and lines", () => {
		expect(markdownText("## You can now\n\n- one\n- two\n> three")).toBe(
			"You can now one two three"
		);
	});

	test("bold, slanted, struck and code", () => {
		expect(markdownText("**Big** *sale*, _now_ ~~later~~ `sv_gravity`")).toBe(
			"Big sale, now later sv_gravity"
		);
		expect(markdownText("This is **very imp..")).toBe("This is very imp..");
	});

	test("ordinary text stays as it is", () => {
		for (const text of [
			"2 * 3 * 4 is 24",
			"cp_dustbowl_event and pl_upward",
			"#1 on the board",
			"[ENDED] Payload night!",
			"They aren\\'t gone but...",
		]) {
			expect(markdownText(text)).toBe(text);
		}
	});
});
