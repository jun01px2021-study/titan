/// <reference types="bun" />

// The item of a feed post (#840, #1708) in its banner, as a page without the
// site's item pictures (Titan Desktop) draws it.
import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { AnnouncementBanner } from "@/components/social/announcement";
import { announcementStyle } from "@/components/social/announcement-kinds";
import { ItemLink, MoreItems, moreItems } from "@/components/social/post-items";
import type { FeedPost, SystemEvent } from "@/components/social/types";
import type { ItemCardProps } from "@/lib/item-slots";

const event = (items?: SystemEvent["items"], subtitle = ""): SystemEvent => ({
	href: "/drops",
	icon: "donate",
	items,
	subtitle,
	title: "Ana kept 2 rare weapons",
});

const hat: ItemCardProps = {
	fn: "",
	href: "/item/7",
	id: "65f0000000000000000000b1",
	image: "https://titan.tf/assets/images/items/hat.png",
	name: "Fancy Hat",
	quality: "rare",
	type: "Hat",
};

const link = (item: ItemCardProps) =>
	renderToStaticMarkup(<ItemLink item={item} size={52} />);

const banner = (kind: string, shown: SystemEvent) => {
	const post = { author: null, event: shown, kind } as unknown as FeedPost;
	const style = announcementStyle(post);
	return style
		? renderToStaticMarkup(<AnnouncementBanner post={post} style={style} />)
		: "";
};

describe("ItemLink", () => {
	test("opens its item, in its quality", () => {
		const html = link(hat);
		expect(html).toContain('href="/item/7"');
		expect(html).toContain('aria-label="Fancy Hat, Rare"');
		expect(html).toContain('data-quality="rare"');
	});

	test("several of one item show how many", () => {
		const html = link({ ...hat, count: 3 });
		expect(html).toContain('aria-label="3x Fancy Hat, Rare"');
		expect(html).toContain("x3</span>");
	});

	test("a copy's effect and wear are named and marked", () => {
		const html = link({
			...hat,
			unusual: { id: 13, name: "Burning Flames" },
			wear: { left: 200, max: 400, name: "Field-Tested", percent: 50 },
		});
		expect(html).toContain(
			'aria-label="Unusual Fancy Hat, Rare, Unusual Effect: Burning Flames, Field-Tested, 200 of 400"'
		);
		expect(html).toContain('title="Unusual Effect: Burning Flames"');
		expect(html).toContain('role="meter"');
	});
});

describe("the other items", () => {
	test("count every copy and those the server did not send", () => {
		const items = { list: [hat, { ...hat, count: 3 }], more: 4 };
		expect(moreItems(event(items))).toBe(7);
		const html = renderToStaticMarkup(<MoreItems event={event(items)} />);
		expect(html).toContain("+7 more");
		expect(html).toContain('aria-haspopup="dialog"');
	});

	test("no count when the one item is shown", () => {
		const one = event({ list: [hat], more: 0 });
		expect(renderToStaticMarkup(<MoreItems event={one} />)).toBe("");
		expect(renderToStaticMarkup(<MoreItems event={event()} />)).toBe("");
	});
});

describe("AnnouncementBanner", () => {
	const items = { list: [hat, { ...hat, name: "Old Hat" }], more: 0 };

	test("the best item takes the place of the drawing", () => {
		for (const kind of ["weapon_kept", "rare_drop"]) {
			const html = banner(kind, event(items));
			expect(html).toContain("data-item");
			expect(html).toContain('class="ann-item"');
			expect(html).not.toContain("ann-art");
			expect(html).toContain('href="/item/7"');
			expect(html).toContain("+1 more");
		}
	});

	test("its name stands in for a line the server left empty", () => {
		expect(banner("weapon_kept", event(items))).toContain("Fancy Hat <");
		const said = banner("weapon_kept", event(items, "Taken from a giant."));
		expect(said).toContain("Taken from a giant.");
		expect(said).not.toContain("Fancy Hat <");
	});

	test("a post without items keeps its drawing", () => {
		const html = banner("weapon_kept", event());
		expect(html).toContain("ann-art");
		expect(html).not.toContain("data-item");
	});
});
