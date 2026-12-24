// Items handed out by staff or at an event (#1622). No database.
import { describe, expect, test } from "bun:test";
import {
	lunarNewYearEnd,
	lunarNewYearStart,
	RED_PACKET_LEGACY_ID,
} from "@hype/contracts/lunar-new-year";
import { mongoose } from "@hype/db";

import { givenWays } from "./given-ways";
import type { CatalogDoc } from "./view";
import { statusOf } from "./ways";

const NOW = new Date("2026-12-20T12:00:00Z");

const doc = (over: Partial<CatalogDoc>): CatalogDoc => ({
	_id: new mongoose.Types.ObjectId(),
	name: "Test hat",
	quality: "Common",
	type: "Emote",
	...over,
});

/** The ways of the last of `docs`. */
function waysOfLast(docs: CatalogDoc[], now = NOW) {
	const last = docs.at(-1);
	return givenWays(docs, now).ways.get(String(last?._id)) ?? [];
}

describe("Titanium copies", () => {
	const base = doc({});
	const titanium = (over: Partial<CatalogDoc> = {}) =>
		doc({ quality: "Titanium", ...over });

	test("staff give the copy of an item, linked or with its name", () => {
		for (const copy of [titanium({ parentId: base._id }), titanium()]) {
			expect(waysOfLast([base, copy])).toMatchObject([
				{
					href: "/docs/economy#item-rarities",
					label: "Given by staff",
					source: "staff",
					state: "now",
				},
			]);
		}
		// The item itself is not given by staff.
		expect(waysOfLast([titanium(), base])).toEqual([]);
	});

	test("no new copy of an item that is used up, or of a retired one", () => {
		const used = doc({ type: "Consumable" });
		const retired = doc({ retiredAt: NOW });
		for (const docs of [
			[used, titanium({ type: "Consumable" })],
			[retired, titanium()],
			[base, titanium({ retiredAt: NOW })],
		]) {
			const ways = waysOfLast(docs);
			expect(ways.map((way) => way.label)).toEqual(["Was given by staff"]);
			expect(statusOf(ways)).toBe("gone");
		}
	});

	test("a second copy of the same name is given no more", () => {
		const linked = titanium({ parentId: base._id });
		expect(waysOfLast([base, linked, titanium()])[0]?.state).toBe("past");
	});

	test("a copy of nothing we know stays without a source", () => {
		expect(waysOfLast([base, titanium({ name: "Other" })])).toEqual([]);
		const orphan = titanium({ parentId: new mongoose.Types.ObjectId() });
		expect(waysOfLast([base, orphan])).toEqual([]);
	});
});

describe("the Red Packet", () => {
	const packet = doc({ legacyId: RED_PACKET_LEGACY_ID });
	const at = (time: number | null) => new Date(time ?? Number.NaN);

	test("comes later, is given in the festival, then is over", () => {
		const before = givenWays([packet], NOW);
		expect(before.planned.has(String(packet._id))).toBe(true);
		expect(before.ways.size).toBe(0);
		expect(waysOfLast([packet], at(lunarNewYearStart(2027)))).toMatchObject([
			{
				detail: "One a year, after 5 hours of play",
				label: "Lunar New Year",
				state: "now",
			},
		]);
		expect(waysOfLast([packet], at(lunarNewYearEnd(2027)))).toMatchObject([
			{ label: "Was given at the Lunar New Year 2027", state: "past" },
		]);
	});
});

describe("awards whose text names the event", () => {
	const award = (description: string, now = NOW) =>
		waysOfLast([doc({ description })], now).map((way) => way.label);

	test("an event of a year that is over", () => {
		const told = ["Was an award in Summer Wars 2017"];
		expect(
			award("Awarded to players who has beat the Summer Wars 2017 event.")
		).toEqual(told);
		expect(
			award(
				"Awarded to players who has upgraded their Summer Wars 2017 coin to A."
			)
		).toEqual(told);
	});

	test("other texts tell nothing", () => {
		expect(award("This user is a veteran member of TitanTF.")).toEqual([]);
		expect(award("Awarded to players who won.")).toEqual([]);
		expect(
			award(
				"Awarded to players who has participated in Summer Wars 2017.",
				new Date("2017-08-01T00:00:00Z")
			)
		).toEqual([]);
	});
});
