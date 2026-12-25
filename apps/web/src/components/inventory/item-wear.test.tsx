/// <reference types="bun" />
// The wear of a weapon kept in MvM (#1599) on the tile, the hover card and
// the inspect window; an item without wear shows nothing.
import { describe, expect, test } from "bun:test";
import type { WeaponWear } from "@hype/contracts/weapon-wear";
import { Dialog } from "@hype/ui/components/dialog";

import { ItemTile } from "@/components/items/item-tile";
import { asPresent } from "@/components/items/present";
import { ItemPreviewCard } from "@/components/items/preview/item-preview-card";
import type { ShownItem } from "@/components/items/preview/preview-data";
import { shownItem } from "@/components/items/preview/preview-from";
import {
	allSwitches,
	renderWithSwitches,
} from "@/lib/testing/render-with-switches";

import { InspectBody } from "./inspect-dialog";
import type { InventoryRow } from "./types";

const TEXT = "Field-Tested, 212 of 400";
const METER = 'role="meter"';
/** The part of the bar over full durability. */
const EXTRA = "flex-1 rounded-full bg-success";

const WEAR: WeaponWear = {
	left: 212,
	max: 400,
	name: "Field-Tested",
	percent: 53,
};

const REINFORCED: WeaponWear = {
	left: 600,
	max: 400,
	name: "Reinforced",
	percent: 150,
};

const BROKEN: WeaponWear = { left: 0, max: 400, name: "Broken", percent: 0 };
/** The veil with the cracks over a broken weapon's picture. */
const CRACKED = "data-broken";

const PLAIN: InventoryRow = {
	count: 1,
	description: "",
	favourite: false,
	function: "",
	id: "6b17c15cc0fdef37b62cd289",
	image: "",
	itemId: "6b17c15cc0fdef37b62cd290",
	legacyId: 7,
	limited: false,
	name: "Robot Scattergun",
	price: 0,
	quality: "Rare",
	sale: 0,
	serial: 12_045,
	type: "Custom Weapon",
};
const WORN: InventoryRow = { ...PLAIN, wear: WEAR };
const LEGEND: InventoryRow = { ...PLAIN, wear: null };
const HIDDEN: InventoryRow = {
	...WORN,
	wrap: { at: "2026-12-20T00:00:00.000Z", by: null, self: false },
};

const PLACES = {
	card: (item: InventoryRow) => (
		<ItemPreviewCard item={shownItem(asPresent(item))} />
	),
	inspect: (item: InventoryRow) => (
		<Dialog open>
			<InspectBody
				actions={null}
				item={asPresent(item)}
				onDone={() => undefined}
			/>
		</Dialog>
	),
	tile: (item: InventoryRow) => <ItemTile item={item} />,
};

test("a small broken tile has the cracks and no room for the word", () => {
	const html = renderWithSwitches(
		<ItemTile item={{ ...WORN, wear: BROKEN }} size={32} />,
		allSwitches(true)
	);
	expect(html).toContain(CRACKED);
	expect(html).not.toContain(">Broken</span>");
});

describe("the hover card waits for its item (#1621)", () => {
	const card = (item: ShownItem) =>
		renderWithSwitches(<ItemPreviewCard item={item} />, allSwitches(true));

	test("while the catalog is asked for what the place did not have", () => {
		const item = { ...shownItem(PLAIN), function: undefined };
		expect(card(item)).toContain("data-filling");
	});

	test("not when the place had every field", () => {
		const item = { ...shownItem(PLAIN), description: "", function: "" };
		expect(card(item)).not.toContain("data-filling");
	});
});

for (const [name, place] of Object.entries(PLACES)) {
	const render = (item: InventoryRow) =>
		renderWithSwitches(place(item), allSwitches(true));

	describe(`wear on the ${name}`, () => {
		test("shows the name, the numbers and the bar", () => {
			const html = render(WORN);
			expect(html).toContain(TEXT);
			expect(html).toContain(METER);
			expect(html).toContain("width:53%");
		});

		test("shows a reinforced weapon's own number and part of the bar", () => {
			const html = render({ ...WORN, wear: REINFORCED });
			expect(html).toContain("Reinforced · 150%");
			expect(html).toContain("width:67%");
			expect(html).toContain(EXTRA);
			expect(render(WORN)).not.toContain(EXTRA);
		});

		test("shows a broken weapon grey, cracked and with the word", () => {
			const html = render({ ...WORN, wear: BROKEN });
			expect(html).toContain(CRACKED);
			expect(html).toContain("grayscale");
			expect(html).toContain(">Broken</span>");
			expect(html).not.toContain("0 of 400");
			expect(render(WORN)).not.toContain(CRACKED);
		});

		test("shows nothing for an item that never wears", () => {
			expect(render(PLAIN)).not.toContain(METER);
			expect(render(LEGEND)).not.toContain(METER);
		});

		test("stays hidden inside someone else's present", () => {
			const html = render(HIDDEN);
			expect(html).not.toContain(METER);
			expect(html).not.toContain(TEXT);
		});
	});
}
