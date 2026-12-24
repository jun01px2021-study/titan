import { describe, expect, test } from "bun:test";

import { buildVoucher, type VoucherInput } from "./voucher-rules";

const NOW = new Date("2026-03-01T12:00:00Z");
const ITEM = "a".repeat(24);
const INPUT: VoucherInput = {
	code: " SPRING ",
	itemId: null,
	itemIds: null,
	kind: "percent",
	name: " Spring sale ",
	source: "code",
	uses: "100",
	validity: "1w",
	value: "10",
};
const build = (over: Partial<VoucherInput>) =>
	buildVoucher({ ...INPUT, ...over }, NOW);

describe("buildVoucher", () => {
	test("a code with a percentage", () => {
		expect(build({})).toEqual({
			body: {
				code: "SPRING",
				itemIds: [],
				kind: "percent",
				name: "Spring sale",
				uses: 100,
				validSeconds: 604_800,
				value: 10,
			},
		});
	});

	test("an item with a fixed amount carries no code and no uses", () => {
		expect(
			build({
				itemId: ITEM,
				itemIds: [ITEM],
				kind: "fixed",
				source: "item",
				value: "2.50",
			})
		).toEqual({
			body: {
				itemId: ITEM,
				itemIds: [ITEM],
				kind: "fixed",
				name: "Spring sale",
				uses: 0,
				validSeconds: 604_800,
				value: 250,
			},
		});
	});

	test("the wrong input is refused", () => {
		const wrong: Partial<VoucherInput>[] = [
			{ name: " " },
			{ code: "ab" },
			{ code: "two words" },
			{ source: "item" },
			{ uses: "" },
			{ value: "0" },
			{ value: "101" },
			{ value: "2.5" },
			{ kind: "fixed", value: "0" },
			{ kind: "fixed", value: "1000.01" },
			{ itemIds: [] },
			{ validity: "never" },
			{ validity: "date:2020-01-01" },
		];
		for (const over of wrong) {
			expect(build(over)).toHaveProperty("invalid");
		}
	});
});
