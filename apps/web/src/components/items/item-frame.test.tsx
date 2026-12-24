/// <reference types="bun" />
// The Unusual border on every shared tile (#1724), from the copy's own
// `unusual`. No icon goes with it (#1971): the effect is said in words.
import { describe, expect, test } from "bun:test";
import type { ReactNode } from "react";

import { ShelfCard } from "@/components/market/browse/shelf";
import { renderWithSwitches } from "@/lib/testing/render-with-switches";

import { itemFrame } from "./item-image";
import { ItemThumb } from "./item-thumb";
import { ItemTile } from "./item-tile";
import { shownItem } from "./preview/preview-from";

const FLAMES = { id: 13, name: "Burning Flames" };
const BORDER = 'data-unusual=""';
const EFFECT = "Unusual Effect: Burning Flames";
const ICON = "lucide-sparkles";
const title = { itemId: "a1", name: "Main Character", quality: "Legendary" };

const draw = (node: ReactNode) => renderWithSwitches(node, null);
const said = (html: string) => html.split(EFFECT).length - 1;

test("the frame keeps the rarity and adds the Unusual border", () => {
	const frame = itemFrame("Legendary", { unusual: FLAMES });
	expect(frame["data-quality"]).toBe("legendary");
	expect(frame["data-unusual"]).toBe("");
	expect(itemFrame("Legendary")["data-unusual"]).toBeUndefined();
});

describe("the small tile", () => {
	test("reads the effect of the item behind its picture", () => {
		const html = draw(
			<ItemThumb
				image=""
				preview={shownItem({ ...title, unusual: FLAMES })}
				quality="Legendary"
			/>
		);
		expect(html).toContain(BORDER);
		expect(html).not.toContain(ICON);
		expect(said(html)).toBe(1);
	});

	test("takes the effect itself where it has no card", () => {
		const html = draw(
			<ItemThumb image="" preview={false} quality="Rare" unusual={FLAMES} />
		);
		expect(html).toContain(BORDER);
		expect(said(html)).toBe(1);
	});

	test("leaves a plain copy as it was", () => {
		const html = draw(
			<ItemThumb image="" preview={shownItem(title)} quality="Rare" />
		);
		expect(html).not.toContain("data-unusual");
		expect(said(html)).toBe(0);
	});
});

describe("the item tile", () => {
	const copy = { ...title, unusual: FLAMES };

	test("has the border and no icon, small or large", () => {
		for (const size of ["sm", 32] as const) {
			const html = draw(<ItemTile item={copy} size={size} />);
			expect(html).toContain(BORDER);
			expect(html).not.toContain(ICON);
			expect(said(html)).toBe(1);
		}
	});

	test("has neither for a plain copy, nor the border for one you lack", () => {
		expect(draw(<ItemTile item={title} />)).not.toContain("data-unusual");
		expect(draw(<ItemTile item={copy} missing />)).not.toContain(
			"data-unusual"
		);
	});

	test("plays the effect only where it is asked for", () => {
		const layer = "rgb(32_18_46/0.9)";
		expect(draw(<ItemTile effect item={copy} />)).toContain(layer);
		expect(draw(<ItemTile item={copy} />)).not.toContain(layer);
		expect(draw(<ItemTile effect item={title} />)).not.toContain(layer);
	});

	test("a wrapped present does not give the effect away", () => {
		const wrap = {
			at: "2026-12-24T00:00:00.000Z",
			by: null,
			self: false,
		};
		const html = draw(<ItemTile effect item={{ ...copy, wrap }} />);
		expect(html).not.toContain("data-unusual");
		expect(html).not.toContain("rgb(32_18_46");
		expect(said(html)).toBe(0);
	});
});

test("a card on a Market shelf has the border and says the effect", () => {
	const item = {
		...title,
		description: "",
		id: "a1",
		image: "",
		legacyId: null,
		price: 0,
		type: "Title",
	};
	const html = draw(
		<ShelfCard item={{ ...item, unusual: FLAMES }} value="12" />
	);
	expect(html).toContain(BORDER);
	expect(html).not.toContain(ICON);
	expect(said(html)).toBe(1);
	expect(draw(<ShelfCard item={item} value="12" />)).not.toContain(
		"data-unusual"
	);
});
