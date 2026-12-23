import { describe, expect, test } from "bun:test";

import { cardLinkOf, pageLinksOf } from "./link-cards";

const GIVEAWAY =
	'<a href="/arcade/giveaways/12" class="page-mention">Giveaway</a>';

describe("the pages of a post that get a card (#1757)", () => {
	test("every mentioned page, in order, and no other link", () => {
		const html = `<p>${GIVEAWAY} <a class="mention" href="/u/1">@A</a> <a class="page-mention" href="/contracts/campaign?set=1&amp;x=2">Contract</a> <a href="/shop">x</a></p>`;
		expect(pageLinksOf(html)).toEqual([
			"/arcade/giveaways/12",
			"/contracts/campaign?set=1&x=2",
		]);
	});

	test("not one in a spoiler, but one after it", () => {
		const html = `<span class="spoiler">a <span>b</span> ${GIVEAWAY}</span>`;
		expect(pageLinksOf(html)).toEqual([]);
		expect(pageLinksOf(`${html} ${GIVEAWAY}`)).toHaveLength(1);
	});

	test("a page is not a link card too", () => {
		expect(cardLinkOf(`<p>${GIVEAWAY}</p>`)).toBeNull();
		expect(
			cardLinkOf(`<p>${GIVEAWAY} <a href="https://example.com/">x</a></p>`)
		).toBe("https://example.com/");
	});
});
