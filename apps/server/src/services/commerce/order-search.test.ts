import { describe, expect, test } from "bun:test";

import { numberHolds } from "../core/list-search-number";
import { orderWordsFilter } from "./order-search";

/** Any word may also be part of an item's name. */
const itemNamed = (word: string) => ({
	"items.name": { $options: "i", $regex: word },
});

describe("orderWordsFilter", () => {
	test("no words, no filter", () => {
		expect(orderWordsFilter([])).toEqual({});
	});

	test("a word becomes the types and statuses whose text holds it", () => {
		expect(orderWordsFilter(["refined"])).toEqual({
			$and: [
				{
					$or: [
						itemNamed("refined"),
						{
							type: { $in: ["Buy Gems", "Buy Refined", "Withdraw Gems"] },
						},
					],
				},
			],
		});
		expect(orderWordsFilter(["pay"])).toEqual({
			$and: [
				{
					$or: [itemNamed("pay"), { status: { $in: ["awaiting_payment"] } }],
				},
			],
		});
	});

	test("part of a word counts, in types and statuses alike", () => {
		expect(orderWordsFilter(["ed"])).toEqual({
			$and: [
				{
					$or: [
						itemNamed("ed"),
						{
							type: {
								$in: [
									"Buy Credits",
									"Buy Gems",
									"Buy Refined",
									"Sell Gems",
									"Withdraw Gems",
								],
							},
						},
						{
							status: {
								$in: ["cancelled", "delivered", "failed", "refunded"],
							},
						},
					],
				},
			],
		});
	});

	test("a number word matches the order number", () => {
		expect(orderWordsFilter(["#1042"])).toEqual({
			$and: [{ $or: [itemNamed("#1042"), numberHolds("legacyId", "1042")] }],
		});
	});

	test("a word no type or status holds only finds item names", () => {
		expect(orderWordsFilter(["gems", ".*"])).toEqual({
			$and: [
				{
					$or: [
						itemNamed("gems"),
						{
							type: { $in: ["Buy Gems", "Sell Gems", "Withdraw Gems"] },
						},
					],
				},
				{ $or: [itemNamed("\\.\\*")] },
			],
		});
	});
});
