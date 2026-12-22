/// <reference types="bun" />

import { describe, expect, test } from "bun:test";
import type { ChestOpenRequest } from "@hype/contracts/inventory";

import { batches, CHESTS_PER_REQUEST, kindAmount } from "./open-chests";

describe("chest opening batches", () => {
	test("picked ids go in batches the server accepts", () => {
		const ids = Array.from({ length: CHESTS_PER_REQUEST + 5 }, (_, i) =>
			String(i)
		);
		const sent = [...batches({ ids }, () => 0)];
		expect(sent).toEqual([
			{ ids: ids.slice(0, CHESTS_PER_REQUEST) },
			{ ids: ids.slice(CHESTS_PER_REQUEST) },
		]);
	});

	test("open N of one kind names the kind in every batch (#1077)", () => {
		let failed = 0;
		const sent: ChestOpenRequest[] = [];
		for (const body of batches(
			{ count: CHESTS_PER_REQUEST + 20, itemId: "chest-kind" },
			() => failed
		)) {
			sent.push(body);
			failed += 2;
		}
		expect(sent).toEqual([
			{ count: CHESTS_PER_REQUEST, itemId: "chest-kind", skip: 0 },
			{ count: 20, itemId: "chest-kind", skip: 2 },
		]);
	});

	test("Unbox N without a kind sends no kind", () => {
		expect([...batches({ count: 3 }, () => 0)]).toEqual([
			{ count: 3, skip: 0 },
		]);
	});

	test("the amount of one kind: blank opens one, never more than owned", () => {
		const kind = { count: 12 };
		expect(kindAmount("", kind)).toBe(1);
		expect(kindAmount("12", kind)).toBe(12);
		expect(kindAmount(" 5 ", kind)).toBe(5);
		expect(kindAmount("13", kind)).toBe("You only have 12 of this chest.");
		expect(kindAmount("0", kind)).toBe("Enter a whole number greater than 0.");
		expect(kindAmount("2.5", kind)).toBe(
			"Enter a whole number greater than 0."
		);
	});
});
