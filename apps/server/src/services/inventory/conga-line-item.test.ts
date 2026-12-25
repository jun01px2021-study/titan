// The Conga Line (#1244): on sale once, as an in-game effect with its own id.
import { describe, expect, test } from "bun:test";

import { SERVER_SIDE_CONSUMABLES } from "@hype/game-contract";
import { CONGA_LINE, CONGA_LINE_ID } from "./conga-line-item";
import { deliverableItems, HOT_POTATO, RELEASED_ITEMS } from "./released-items";

describe("the Conga Line (#1244)", () => {
	test("is listed once and the game contract knows its function", () => {
		expect(CONGA_LINE_ID).toBe(5070);
		expect(RELEASED_ITEMS.filter((i) => i.legacyId === CONGA_LINE_ID)).toEqual([
			CONGA_LINE,
		]);
		expect(deliverableItems()).toContain(CONGA_LINE);
	});

	test("is an in-game effect, so a line that cannot start is refunded", () => {
		const serverSide: readonly string[] = SERVER_SIDE_CONSUMABLES;
		expect(serverSide).not.toContain(CONGA_LINE.function);
		expect(CONGA_LINE.description).toContain("Refused and not spent");
	});

	test("is priced with the Hot Potato", () => {
		expect(CONGA_LINE.price).toBe(HOT_POTATO.price);
		expect(CONGA_LINE.quality).toBe(HOT_POTATO.quality);
	});
});
