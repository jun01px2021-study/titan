/// <reference types="bun" />
// The styles of a copy (#1678) on the tile, the hover card and the inspect
// window: its level after the name, and still colours. Never in a present.
import { describe, expect, test } from "bun:test";
import { Dialog } from "@hype/ui/components/dialog";

import { ItemTile } from "@/components/items/item-tile";
import { asPresent } from "@/components/items/present";
import { ItemPreviewCard } from "@/components/items/preview/item-preview-card";
import { shownItem } from "@/components/items/preview/preview-from";
import {
	allSwitches,
	renderWithSwitches,
} from "@/lib/testing/render-with-switches";

import { InspectBody } from "./inspect-dialog";
import type { InventoryRow } from "./types";

const SHOWN = "Architect Lv 5";

const PLAIN: InventoryRow = {
	count: 1,
	description: "",
	favourite: false,
	function: "FF8800",
	id: "6b17c15cc0fdef37b62cd289",
	image: "",
	itemId: "6b17c15cc0fdef37b62cd290",
	legacyId: 7,
	limited: false,
	name: "Title: Architect",
	price: 0,
	quality: "Rare",
	sale: 0,
	serial: 12_045,
	type: "Player Title",
};
const STYLED: InventoryRow = {
	...PLAIN,
	styles: { level: 5, offered: [], picked: ["level"] },
};
const OFFERED: InventoryRow = {
	...PLAIN,
	styles: { level: 5, offered: ["level"], picked: [] },
};
const HIDDEN: InventoryRow = {
	...STYLED,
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

for (const [name, place] of Object.entries(PLACES)) {
	const render = (item: InventoryRow) =>
		renderWithSwitches(place(item), allSwitches(true));

	describe(`styles on the ${name}`, () => {
		test("the level stands after the name once its owner shows it", () => {
			expect(render(STYLED)).toContain(SHOWN);
		});

		test("a level that is only offered stays hidden", () => {
			for (const item of [PLAIN, OFFERED]) {
				const html = render(item);
				expect(html).toContain("Architect");
				expect(html).not.toContain("Lv 5");
			}
		});

		test("stays hidden inside someone else's present", () => {
			expect(render(HIDDEN)).not.toContain("Lv 5");
		});

		test("nobody but the owner can pick one", () => {
			expect(render(OFFERED)).not.toContain('role="radiogroup"');
		});
	});
}
