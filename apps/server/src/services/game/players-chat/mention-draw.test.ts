// The names in a chat line with mentions, byte for byte (titantf/titan#1568).
import { describe, expect, test } from "bun:test";

import { byteLength } from "@hype/contracts/name-tags";

import {
	CHAT_LINE_BYTES,
	drawMentions,
	drawName,
	type MentionLook,
	STYLED_LINE_BYTES,
} from "../../chat/mention-draw";

const GREEN = "\u000700FF00";
const NBSP = "\u00A0";

const look = (extra: Partial<MentionLook> = {}): MentionLook => ({
	color: "ff66aa",
	icons: [{ color: "FFD700", glyph: "★" }],
	name: "Big Joe ™",
	tags: {
		front: {
			color: "FF0000",
			gradient: "sweep 7 FF0000 0000FF",
			text: "Sir",
		},
	},
	title: null,
	...extra,
});

const line = (message: string) =>
	`\u0001\u0007B8383BAnn\u0007FFFFFF : ${GREEN}${message}`;

const at = (message: string, typed: string, worn: MentionLook, from = 0) => ({
	length: typed.length,
	look: worn,
	start: message.indexOf(typed, from),
});

describe("drawMentions (#1568)", () => {
	test("icon, gradient tag and painted name in one piece, then the line's colour", () => {
		expect(drawName(look(), "full")).toBe(
			`\u0007FFD700★${NBSP}\u0007FF0000S\u0007800080i\u00070000FFr${NBSP}\u0007FF66AABig${NBSP}Joe${NBSP}™`
		);
		const message = "hi @big, ok";
		expect(
			drawMentions(line(message), message, [at(message, "@big", look())])
		).toBe(line(`hi ${drawName(look(), "full")}${GREEN}, ok`));
	});

	test("a mention in a rainbow message (#168): codes between its letters", () => {
		const head = "\u0007B8383BAnn\u0007FFFFFF : ";
		const joe = drawName(look(), "full");
		expect(
			drawMentions(
				`${head}\u0007FF6B6Bh\u0007FFA94Di \u0007FFE066@\u000769DB7Cbig\u00074DD2FF, ok`,
				"hi @big, ok",
				[at("hi @big, ok", "@big", look())]
			)
		).toBe(
			`${head}\u0007FF6B6Bh\u0007FFA94Di \u0007FFE066${joe}\u000769DB7C\u00074DD2FF, ok`
		);
	});

	test("several mentions, each with its own player", () => {
		const message = "@a @b";
		const ann = look({ icons: [], name: "Annie", tags: null });
		const ben = look({ color: "00FFFF", icons: [], name: "Ben", tags: null });
		expect(
			drawMentions(line(message), message, [
				at(message, "@a", ann),
				at(message, "@b", ben),
			])
		).toBe(line(`\u0007FF66AAAnnie${GREEN} \u000700FFFFBen`));
	});

	test("what does not fit goes in order: tag, icons, paint, never the name", () => {
		const bare = `Big${NBSP}Joe${NBSP}™`;
		const kept = new Set<string>();
		for (let fill = 0; fill <= 230; fill += 1) {
			const message = `@big ${"x".repeat(fill)}`;
			const text = drawMentions(line(message), message, [
				at(message, "@big", look()),
			]);
			expect(text).toContain(bare);
			expect(byteLength(text)).toBeLessThanOrEqual(STYLED_LINE_BYTES);
			const parts = [
				text.includes("\u0007FF0000S") ? "tag" : "",
				text.includes("★") ? "icon" : "",
				text.includes("\u0007FF66AA") ? "paint" : "",
			];
			if (byteLength(text) <= CHAT_LINE_BYTES) {
				kept.add(parts.filter(Boolean).join("+") || "name");
			}
		}
		expect([...kept]).toEqual([
			"tag+icon+paint",
			"icon+paint",
			"paint",
			"name",
		]);
	});

	test("a line at the byte limit stays one line, the server tag counted", () => {
		const message = "hi @big";
		const worn = look();
		const full = byteLength(
			drawMentions(line(message), message, [at(message, "@big", worn)])
		);
		const room = CHAT_LINE_BYTES - full;
		const mentions = [at(message, "@big", worn)];
		expect(drawMentions(line(message), message, mentions, room)).toContain(
			"\u0007FF0000S"
		);
		expect(
			drawMentions(line(message), message, mentions, room + 1)
		).not.toContain("\u0007FF0000S");
	});

	test("a changed line: whole @names only, looked for from the end", () => {
		const message = "/spoiler @joe mail a@joe";
		const styled = "\u0001@joe : *Spoiler* \u000800000080 @joe mail a@joe";
		const worn = look({ icons: [], tags: null });
		expect(drawMentions(styled, message, [at(message, "@joe", worn)])).toBe(
			`\u0001@joe : *Spoiler* \u000800000080 \u0007FF66AABig${NBSP}Joe${NBSP}™\u000800000080 mail a@joe`
		);
	});
});
