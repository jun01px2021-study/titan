/// <reference types="bun" />
// The inspect window's buttons sit in rows on phones too (#1473): stacked one
// below the other, the pinned footer covered most of the item.
import { describe, expect, test } from "bun:test";
import { Dialog } from "@hype/ui/components/dialog";

import { asPresent } from "@/components/items/present";
import {
	allSwitches,
	renderWithSwitches,
} from "@/lib/testing/render-with-switches";

import { InspectBody } from "./inspect-dialog";
import type { InspectResult, InventoryRow } from "./types";

const FOOTER_CLASS = /class="([^"]*)" data-slot="dialog-footer"/;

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

const OWNER: NonNullable<InspectResult["actions"]> = {
	equipSlots: [],
	preview: false,
	primary: null,
	sellable: true,
	sellPrice: 60,
};

const render = (actions: InspectResult["actions"]) =>
	renderWithSwitches(
		<Dialog open>
			<InspectBody
				actions={actions}
				item={asPresent(ITEM)}
				onDone={() => undefined}
			/>
		</Dialog>,
		allSwitches(true)
	);

describe("the inspect window's buttons", () => {
	test("an item that stays with its owner has no market button", () => {
		expect(render({ ...OWNER, marketLocked: true })).not.toContain(
			"List on Market"
		);
	});

	test("the market form opens here, not on the Market page", () => {
		expect(render(OWNER)).not.toContain("/market?sell=");
	});

	test("sit in rows, never in one column", () => {
		const html = render(OWNER);
		expect(html).toContain("List on Market");
		const classes = html.match(FOOTER_CLASS)?.[1]?.split(" ") ?? [];
		expect(classes).toContain("flex-row");
		expect(classes).toContain("flex-wrap");
		expect(classes).not.toContain("flex-col-reverse");
	});
});
