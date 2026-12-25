/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "@hype/contracts/auction-rules";

import {
	type HouseAuctionDraft,
	houseAuctionState,
	houseDraftBody,
	houseDraftErrors,
} from "./house-auction-draft";

const NOW = Date.parse("2026-12-25T12:00:00.000Z");
const at = (ms: number) => new Date(NOW + ms).toISOString();

const GOOD: HouseAuctionDraft = {
	endsAt: at(DAY_MS),
	itemId: "0123456789abcdef01234567",
	startPrice: " 0.01 ",
	startsAt: "now",
};
const FINE = { endsAt: null, itemId: null, startPrice: null, startsAt: null };

describe("a new Titan auction", () => {
	test("from one cent, at once or later", () => {
		expect(houseDraftErrors(GOOD, NOW)).toEqual(FINE);
		expect(houseDraftBody(GOOD)).toEqual({
			endsAt: at(DAY_MS),
			itemId: "0123456789abcdef01234567",
			startPrice: "0.01",
			startsAt: null,
		});
		const later = { ...GOOD, startsAt: at(HOUR_MS) };
		expect(houseDraftErrors(later, NOW)).toEqual(FINE);
		expect(houseDraftBody(later)?.startsAt).toBe(at(HOUR_MS));
	});

	test("an empty form names every field and sends nothing", () => {
		const empty = {
			endsAt: null,
			itemId: null,
			startPrice: "",
			startsAt: null,
		};
		const errors = houseDraftErrors(empty, NOW);
		expect(errors.endsAt).toBe("Pick when the auction ends.");
		expect(errors.itemId).toBe("Pick an item to auction.");
		expect(errors.startPrice).toContain("$0.01");
		expect(errors.startsAt).toBe("Pick when the auction starts.");
		expect(houseDraftBody(empty)).toBeNull();
	});

	test("an end before the start is refused", () => {
		const draft = { ...GOOD, endsAt: at(HOUR_MS), startsAt: at(2 * HOUR_MS) };
		expect(houseDraftErrors(draft, NOW).endsAt).toBe(
			"The auction has to run for 10 minutes at least."
		);
	});
});

describe("the pill of a row", () => {
	const row = { endsAt: at(HOUR_MS), startedAt: at(-HOUR_MS) };

	test("planned, running, ending and over", () => {
		const label = (
			change: Partial<Parameters<typeof houseAuctionState>[0]> = {},
			now = NOW
		) => houseAuctionState({ ...row, status: "active", ...change }, now).label;
		expect(label()).toBe("Running");
		expect(label({ startedAt: at(MINUTE_MS) })).toBe("Planned");
		expect(label({}, NOW + HOUR_MS)).toBe("Ending");
		expect(label({ status: "sold" })).toBe("Sold");
		expect(label({ status: "unsold" })).toBe("No bids");
		expect(label({ status: "cancelled" })).toBe("Cancelled");
	});
});
