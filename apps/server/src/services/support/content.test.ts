// Tracking pixels in tickets: external images are shown as links, not loaded.
import { describe, expect, test } from "bun:test";

import { renderMarkdown } from "../../lib/sanitize";
import { linkExternalImages, ticketText } from "./content";

const noEmotes = () => false;

describe("ticketText", () => {
	const old = new Date("2021-04-16T09:00:00Z");

	test("a message of the old site gets its line breaks back", () => {
		expect(ticketText("#### You\\n\\n**Age**: 20\\r\\nBye", old)).toBe(
			"#### You\n\n**Age**: 20\nBye"
		);
	});

	test("a newer message stays as it was typed", () => {
		const path = "C:\\new\\notes";
		expect(ticketText(path, new Date("2026-12-20T09:00:00Z"))).toBe(path);
		expect(ticketText(path)).toBe(path);
	});
});

describe("linkExternalImages", () => {
	test("an external image becomes a link with its alt text", () => {
		const html = linkExternalImages(
			renderMarkdown("look ![pixel <x>](https://evil.example/p.gif)"),
			noEmotes
		);
		expect(html).not.toContain("<img");
		expect(html).toContain('href="https://evil.example/p.gif"');
		expect(html).toContain('rel="nofollow noopener noreferrer ugc"');
		expect(html).toContain("[image: pixel &lt;x&gt;]");
	});

	test("same-site images and emotes stay inline", () => {
		const html = linkExternalImages(
			renderMarkdown(
				"![a](/assets/images/items/hat.png) ![:kek:](https://cdn.example.com/kek.png)"
			),
			(src) => src === "https://cdn.example.com/kek.png"
		);
		expect(html.match(/<img/g)).toHaveLength(2);
	});

	test("a forged emote alt text does not keep a foreign image inline", () => {
		const html = linkExternalImages(
			renderMarkdown("![:kek:](https://evil.example/p.gif)"),
			noEmotes
		);
		expect(html).not.toContain("<img");
	});

	test("protocol-relative sources are not same-site", () => {
		expect(
			linkExternalImages('<p><img src="//evil.example/p.gif"></p>', noEmotes)
		).not.toContain("<img");
	});
});
