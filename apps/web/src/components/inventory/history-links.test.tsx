/// <reference types="bun" />
// An item in the inventory links to its copy's history page (#1402) from
// both places a player opens it: the inspect window, and the item card of
// its tile (hover on desktop, the long-press drawer on phones). No serial,
// no link; a present someone else wrapped never links to what is inside.
import { describe, expect, test } from "bun:test";
import { Dialog } from "@hype/ui/components/dialog";

import { asKnown } from "@/components/items/present";
import { ItemPreviewCard } from "@/components/items/preview/item-preview-card";
import { shownItem } from "@/components/items/preview/preview-from";
import {
	allSwitches,
	renderWithSwitches,
} from "@/lib/testing/render-with-switches";

import { InspectBody } from "./inspect-dialog";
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
	actions: InspectResult["actions"] = null
) =>
	renderWithSwitches(
		<Dialog open>
			<InspectBody
				actions={actions}
				item={asKnown(item)}
				onDone={() => undefined}
			/>
		</Dialog>,
		allSwitches(true)
	);

const card = (item: InventoryRow) =>
	renderWithSwitches(
		<ItemPreviewCard item={shownItem(item)} />,
		allSwitches(true)
	);

describe("inspect window", () => {
	test("links to the copy's history for visitors and its owner", () => {
		expect(inspect(ITEM)).toContain(HREF);
		expect(inspect(ITEM, OWNER)).toContain(HREF);
	});

	test("no serial: no link", () => {
		const html = inspect(NO_SERIAL, OWNER);
		expect(html).toContain("Party Hat");
		expect(html).not.toContain(ANY_HISTORY);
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

	test("a present: what is inside, only for who wrapped it (#1778)", () => {
		const mine = card({ ...ITEM, wrap: { ...PRESENT, self: true } });
		expect(mine).toContain("A Carefully Wrapped Gift");
		expect(mine).toContain("Party Hat");
		expect(mine).toContain(HREF);
		const hidden = card({ ...ITEM, wrap: { ...PRESENT, self: false } });
		expect(hidden).toContain("A Carefully Wrapped Gift");
		expect(hidden).not.toContain("Party Hat");
		expect(hidden).not.toContain(ANY_HISTORY);
	});

	test("no serial: no link", () => {
		const html = card(NO_SERIAL);
		expect(html).toContain("Party Hat");
		expect(html).not.toContain(ANY_HISTORY);
	});
});
