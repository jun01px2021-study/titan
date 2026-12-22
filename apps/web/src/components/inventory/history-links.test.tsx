/// <reference types="bun" />
// An item in the inventory links to its copy's history page (#1402) from
// both places a player opens it: the inspect window, and the item card of
// its tile (hover on desktop, the long-press drawer on phones). No serial,
// no link; a present someone else wrapped never links to what is inside.
import { describe, expect, test } from "bun:test";
import { Dialog } from "@hype/ui/components/dialog";

import { asPresent } from "@/components/items/present";
import { ItemPreviewCard } from "@/components/items/preview/item-preview-card";
import {
	allSwitches,
	renderWithSwitches,
} from "@/lib/testing/render-with-switches";

import { InspectBody } from "./inspect-dialog";
import { tilePreview } from "./item-tile";
import type { InspectResult, InventoryRow } from "./types";

const HREF = 'href="/item/12045"';
const ANY_HISTORY = 'href="/item/';

const ITEM: InventoryRow = {
	count: 1,
	description: "A hat.",
	favourite: false,
	function: "",
	id: "6b17c15cc0fdef37b62cd289",
	image: "",
	itemId: "6b17c15cc0fdef37b62cd290",
	legacyId: 7,
	limited: false,
	name: "Party Hat",
	price: 100,
	quality: "Rare",
	sale: 0,
	serial: 12_045,
	type: "Collectable",
};
const NO_SERIAL: InventoryRow = { ...ITEM, serial: null };
const PRESENT = { at: "2026-12-20T00:00:00.000Z", by: null };

const OWNER: InspectResult["actions"] = {
	equipSlots: [],
	preview: false,
	primary: null,
	sellable: true,
	sellPrice: 60,
};

const inspect = (
	item: InventoryRow,
	actions: InspectResult["actions"] = null,
	on = true
) =>
	renderWithSwitches(
		<Dialog open>
			<InspectBody
				actions={actions}
				item={asPresent(item)}
				onDone={() => undefined}
			/>
		</Dialog>,
		allSwitches(on)
	);

const card = (item: InventoryRow, on = true) =>
	renderWithSwitches(
		<ItemPreviewCard item={tilePreview(item)} />,
		allSwitches(on)
	);

describe("inspect window", () => {
	test("links to the copy's history for visitors and its owner", () => {
		expect(inspect(ITEM)).toContain(HREF);
		expect(inspect(ITEM, OWNER)).toContain(HREF);
	});

	test("no serial or item history off: no link", () => {
		for (const html of [
			inspect(NO_SERIAL, OWNER),
			inspect(ITEM, OWNER, false),
		]) {
			expect(html).toContain("Party Hat");
			expect(html).not.toContain(ANY_HISTORY);
		}
	});

	test("a present: a link for who wrapped it, none for anyone else", () => {
		const mine = { ...ITEM, wrap: { ...PRESENT, self: true } };
		const hidden = { ...ITEM, wrap: { ...PRESENT, self: false } };
		expect(inspect(mine, OWNER)).toContain(HREF);
		const html = inspect(hidden, OWNER);
		expect(html).not.toContain("Party Hat");
		expect(html).not.toContain(ANY_HISTORY);
	});
});

describe("item card of an inventory tile", () => {
	test("links to the copy's history", () => {
		expect(card(ITEM)).toContain(HREF);
	});

	test("no serial or item history off: no link", () => {
		for (const html of [card(NO_SERIAL), card(ITEM, false)]) {
			expect(html).toContain("Party Hat");
			expect(html).not.toContain(ANY_HISTORY);
		}
	});
});
