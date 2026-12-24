/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { workshopPage, workshopQuery } from "./workshop-query";

describe("workshopQuery", () => {
	test("keeps every filter the list offers", () => {
		const all = {
			items: "Hat,Taunt",
			maps: "Payload",
			missionMaps: "mvm_bigrock",
			rafmod: "no",
			scope: "mine,others",
			search: "big rock",
			sort: "A-Z",
			statuses: "pending,closed_mod",
			tiers: "expert,666",
			types: "Map,Mission",
			waves: "short,long",
		};
		expect(workshopQuery(all)).toEqual(all);
	});

	test("an old link keeps the sort the list no longer shows", () => {
		expect(workshopQuery({ sort: "worst" })).toEqual({ sort: "worst" });
	});

	test("leaves out what the API would refuse and keeps the rest", () => {
		expect(
			workshopQuery({
				rafmod: "maybe",
				scope: "everyone",
				sort: "zzz",
				statuses: "pending,lost",
				types: "Map,Hat",
				utm_source: "feed",
			})
		).toEqual({ statuses: "pending", types: "Map" });
		expect(workshopQuery({ items: `${"a".repeat(65)},Hat` })).toEqual({
			items: "Hat",
		});
		expect(workshopQuery({ search: "a".repeat(120) }).search).toHaveLength(100);
		expect(workshopQuery({ sort: ["top", "new"] })).toEqual({});
	});

	test("a page is a number the API takes", () => {
		expect(workshopPage("3")).toBe("3");
		expect(workshopPage("10000")).toBe("10000");
		for (const page of ["0", "abc", "10001", "-1", "1.5", ["2"], undefined]) {
			expect(workshopPage(page)).toBeUndefined();
		}
	});
});
