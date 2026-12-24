/// <reference types="bun" />

// "Random Item" loadout slots on the website: the empty-pool warning and the
// slot name that says which favourite the game uses now.

import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { ItemTile } from "@/components/items/item-tile";
import { CARD_ONLY } from "@/components/items/preview/hover-press";
import { renderWithSwitches } from "@/lib/testing/render-with-switches";

import {
	EMPTY_POOL_WARNING,
	EmptyPoolNote,
	isEmptyRandom,
	SlotTile,
	slotText,
} from "./loadout-slot-tile";
import type { ItemDef, LoadoutSlotView } from "./types";

const trailItem: ItemDef = {
	description: "",
	function: "",
	image: "",
	itemId: "64b000000000000000000001",
	legacyId: null,
	limited: false,
	name: "Fire Trail",
	price: 0,
	quality: "Unique",
	sale: 0,
	type: "Trail",
};

const slot = (over: Partial<LoadoutSlotView>): LoadoutSlotView => ({
	category: "Trail",
	favourite: false,
	group: "Cosmetics",
	item: null,
	label: "Trail",
	poolSize: null,
	random: false,
	rolled: null,
	slot: 16,
	...over,
});

describe("random slot with no favourite that fits", () => {
	const empty = slot({ poolSize: 0, random: true });

	test("is flagged and warned about under its group", () => {
		expect(isEmptyRandom(empty)).toBe(true);
		const html = renderToStaticMarkup(<EmptyPoolNote slots={[empty]} />);
		expect(html).toContain('role="status"');
		expect(html).toContain(`Trail: ${EMPTY_POOL_WARNING}`);
		expect(EMPTY_POOL_WARNING).toBe(
			"No favourite items fit this slot, favourite some first."
		);
	});

	test("several empty slots share one line", () => {
		const badge = slot({ label: "Badge", poolSize: 0, random: true, slot: 10 });
		const html = renderToStaticMarkup(<EmptyPoolNote slots={[empty, badge]} />);
		expect(html).toContain(
			"Trail, Badge: No favourite items fit these slots, favourite some first."
		);
	});

	test("says the slot has nothing yet", () => {
		expect(slotText(empty)).toBe("Trail: Random Item (now nothing yet)");
	});
});

test("a Chat Bubble slot is a tile with the phrase on it (#1735)", () => {
	const bubble = {
		...trailItem,
		function: "#FFFFFF|Push now!",
		name: "Push now!",
		type: "Chat Bubble",
	};
	const html = renderWithSwitches(
		<SlotTile
			onClick={() => undefined}
			slot={slot({
				category: "Chat Bubble",
				group: "Chat Bubbles",
				item: bubble,
				label: "Bubble 1",
				slot: 69,
			})}
		/>,
		null
	);
	expect(html).toContain('aria-label="Bubble 1: Unique Push now!"');
	expect(html).toContain("/art/drawn/chat-bubble.webp");
	expect(html).toContain("item-frame");
});

test("a click on a slot closes its preview card, a plain tile keeps it (#1806)", () => {
	const filled = renderWithSwitches(
		<SlotTile onClick={() => undefined} slot={slot({ item: trailItem })} />,
		null
	);
	expect(filled).toContain("data-item-hover");
	expect(filled).not.toContain(CARD_ONLY);
	const plain = renderWithSwitches(<ItemTile item={trailItem} />, null);
	expect(plain).toContain("data-item-hover");
	expect(plain).toContain(CARD_ONLY);
});

describe("random slot with a pool", () => {
	const filled = slot({ poolSize: 2, random: true, rolled: trailItem });

	test("is not warned about", () => {
		expect(isEmptyRandom(filled)).toBe(false);
		expect(renderToStaticMarkup(<EmptyPoolNote slots={[filled]} />)).toBe("");
	});

	test("names the rolled favourite", () => {
		expect(slotText(filled)).toBe("Trail: Random Item (now Unique Fire Trail)");
	});

	test("plain slots never warn", () => {
		const plain = slot({ item: trailItem });
		expect(isEmptyRandom(plain)).toBe(false);
		expect(isEmptyRandom(slot({}))).toBe(false);
		expect(slotText(plain)).toBe("Trail: Unique Fire Trail");
	});

	test("an Unusual copy says its effect (#1724)", () => {
		const unusual = { id: 13, name: "Burning Flames" };
		const item = { ...trailItem, unusual };
		expect(slotText(slot({ item }))).toBe(
			"Trail: Unique Fire Trail, Unusual Effect: Burning Flames"
		);
		expect(slotText(slot({ random: true, rolled: item }))).toBe(
			"Trail: Random Item (now Unique Fire Trail, Unusual Effect: Burning Flames)"
		);
	});
});
