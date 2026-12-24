import { describe, expect, test } from "bun:test";
import type { ConsoleLine } from "@hype/contracts/server-console";

import { consoleTitle, packConsoleMessages } from "./messages";

const line = (seq: number, text: string): ConsoleLine => ({
	kind: "chat",
	seq,
	t: Date.UTC(2026, 11, 24, 10, 0, seq % 60),
	text,
});

describe("console lines in Discord (titantf/titan#1748)", () => {
	test("groups lines in one code block with their time", () => {
		const { full, messages } = packConsoleMessages("**#1 a**", [
			line(1, "one"),
			{ ...line(2, "> status"), by: "Boss" },
		]);
		expect(full).toBe(false);
		expect(messages).toEqual([
			{
				last: 2,
				message: {
					allowed_mentions: { parse: [] },
					content:
						"**#1 a**\n```\n[10:00:01] one\n[10:00:02] Boss: > status\n```",
				},
			},
		]);
	});

	test("a line can not leave the code block or call anyone", () => {
		const [post] = packConsoleMessages("t", [
			line(1, "``` @everyone"),
		]).messages;
		expect(post?.message.content?.split("```")).toHaveLength(3);
		expect(post?.message.allowed_mentions).toEqual({ parse: [] });
	});

	test("no message is too long, and what did not fit is said", () => {
		const lines = Array.from({ length: 100 }, (_, i) =>
			line(i + 1, "x".repeat(300))
		);
		const { full, messages } = packConsoleMessages("title", lines, 3);
		expect(full).toBe(true);
		expect(messages).toHaveLength(3);
		for (const { message } of messages) {
			expect(message.content?.length ?? 0).toBeLessThan(2000);
		}
		expect(messages[2]?.last).toBeLessThan(100);
	});

	test("nothing new, no message", () => {
		expect(packConsoleMessages("t", []).messages).toEqual([]);
	});

	test("the server's name is plain text", () => {
		expect(consoleTitle({ label: "7", name: "a **b** `c` <@1>" })).toBe(
			"**#7 a b c 1**"
		);
	});

	test("a server without a name has its number, and an emoji is never cut", () => {
		expect(consoleTitle({ label: "7", name: "" })).toBe("**#7**");
		const long = consoleTitle({ label: "7", name: `a${"😀".repeat(90)}` });
		expect(long).toBe(`**#7 a${"😀".repeat(79)}**`);
	});

	test("half an emoji at the end of a cut line is left out", () => {
		const { messages } = packConsoleMessages("**#7**", [line(1, "hi \ud83d")]);
		expect(messages[0]?.message.content).toContain("hi \n");
	});
});
