/// <reference types="bun" />
// Gift Wrap in the item window: what holding the button uses up, why an item
// cannot be wrapped, and the Gift Wrap's own window (#2060).
import { expect, test } from "bun:test";
import {
	GIFT_WRAP_FUNCTION,
	type GiftWrapState,
} from "@hype/contracts/gift-wrap";

import {
	allSwitches,
	renderWithSwitches,
} from "@/lib/testing/render-with-switches";

import { GiftWrapPanel, WrapOffer } from "./gift-wrap";
import type { InventoryRow } from "./types";

const nothing = () => undefined;

const offer = (state: Partial<GiftWrapState>, wrapping = false) =>
	renderWithSwitches(
		<WrapOffer
			onWrap={nothing}
			state={{ blocked: null, takesOff: false, wrap: null, wraps: 2, ...state }}
			wrapping={wrapping}
		/>,
		allSwitches(true)
	);

test("holding names the Gift Wrap it uses up", () => {
	const html = offer({});
	expect(html).toContain("Hold to wrap as a present");
	expect(html).toContain("Uses 1 of your 2 Gift Wraps.");
	expect(offer({ wraps: 1 })).toContain("Uses 1 of your 1 Gift Wrap.");
});

test("an item that cannot be wrapped says why and has no button", () => {
	const html = offer({ blocked: "Untradable items cannot be wrapped." });
	expect(html).toContain("Untradable items cannot be wrapped.");
	expect(html).not.toContain("Hold to wrap");
});

test("a Gift Wrap offers to choose the item in its own window (#2060)", () => {
	const item: InventoryRow = {
		count: 1,
		description: "",
		favourite: false,
		function: GIFT_WRAP_FUNCTION,
		id: "6b17c15cc0fdef37b62cd289",
		image: "",
		itemId: "6b17c15cc0fdef37b62cd290",
		legacyId: null,
		limited: false,
		name: "Gift Wrap",
		price: 1999,
		quality: "Uncommon",
		sale: 0,
		type: "Consumable",
	};
	const html = renderWithSwitches(
		<GiftWrapPanel
			item={item}
			onDone={nothing}
			present={{
				phase: "still",
				unwrap: nothing,
				wrap: nothing,
				wrapping: false,
			}}
		/>,
		allSwitches(true)
	);
	expect(html).toContain("Choose an item to wrap");
	expect(html).not.toContain("Hold to wrap");
});
