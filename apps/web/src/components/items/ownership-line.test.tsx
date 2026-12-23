/// <reference types="bun" />
// How many of an item a player has and ever had (#1666): the item window's
// line and the tiles of the collection book, where an item they had before
// looks different from one they never had.
import { describe, expect, test } from "bun:test";
import type { CollectionItem } from "@hype/contracts/inventory";

import { BookTile } from "@/components/inventory/collection-panels";
import {
	allSwitches,
	renderWithSwitches,
} from "@/lib/testing/render-with-switches";

import { OwnershipLine } from "./ownership-line";

const ITEM: CollectionItem = {
	available: false,
	image: "",
	itemId: "6b17c15cc0fdef37b62cd290",
	name: "Party Hat",
	owned: false,
	quality: "Rare",
};
const NEVER_LOOK = "border-dashed";

const tile = (item: Partial<CollectionItem>) =>
	renderWithSwitches(
		<BookTile item={{ ...ITEM, ...item }} />,
		allSwitches(true)
	);

describe("the item window", () => {
	test("says how many ever and how many now", () => {
		const html = renderWithSwitches(
			<OwnershipLine ownership={{ broken: 0, now: 3, total: 1200 }} />,
			allSwitches(true)
		);
		expect(html).toContain("Owned 1,200 in total · 3 now<");
	});

	test("a weapon also says how many broke", () => {
		const html = renderWithSwitches(
			<OwnershipLine ownership={{ broken: 2, now: 0, total: 5 }} />,
			allSwitches(true)
		);
		expect(html).toContain("Owned 5 in total · 0 now · 2 broke<");
	});

	test("nothing for a present", () => {
		expect(
			renderWithSwitches(<OwnershipLine ownership={null} />, allSwitches(true))
		).not.toContain("Owned");
	});
});

describe("a tile of the book", () => {
	test("never had: dashed, without counts", () => {
		const html = tile({});
		expect(html).toContain(NEVER_LOOK);
		expect(html).not.toContain("total");
	});

	test("had before: its own look, with the counts", () => {
		const html = tile({ ownership: { broken: 0, now: 0, total: 12 } });
		expect(html).not.toContain(NEVER_LOOK);
		expect(html).toContain("opacity-60");
		expect(html).toContain("0 now");
		expect(html).toContain("12 total");
		// The screen reader gets it from the tile itself.
		expect(html).toContain(
			'aria-label="Rare Party Hat, Owned 12 in total · 0 now"'
		);
	});

	test("slotted: in colour", () => {
		const html = tile({
			owned: true,
			ownership: { broken: 0, now: 1, total: 2 },
		});
		expect(html).not.toContain(NEVER_LOOK);
		expect(html).not.toContain("opacity-60");
	});
});
