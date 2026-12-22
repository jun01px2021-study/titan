import { describe, expect, test } from "bun:test";

import { shareByKind } from "./kind-share";

const kindOf = (row: string) => row.split("#")[0] ?? "";
const copies = (kind: string, count: number) =>
	Array.from({ length: count }, (_, i) => `${kind}#${i}`);

describe("shareByKind", () => {
	test("keeps everything that fits", () => {
		const rows = [...copies("hat", 3), ...copies("tag", 2)];
		expect(shareByKind(rows, 5, kindOf)).toEqual(rows);
	});

	test("an item after thousands of copies of another one stays in the list", () => {
		const rows = [...copies("crate", 9000), ...copies("hat", 2)];
		const list = shareByKind(rows, 5000, kindOf);
		expect(list).toContain("hat#0");
		expect(list).toContain("hat#1");
		expect(list).toHaveLength(5000);
	});

	test("shortens only the kinds with the most copies, first copies first", () => {
		const rows = [
			...copies("crate", 50),
			...copies("key", 40),
			...copies("hat", 4),
		];
		expect(shareByKind(rows, 24, kindOf)).toEqual([
			...copies("crate", 10),
			...copies("key", 10),
			...copies("hat", 4),
		]);
	});

	test("never goes over the limit with more kinds than places", () => {
		const rows = ["a", "b", "c", "d"].flatMap((kind) => copies(kind, 2));
		expect(shareByKind(rows, 3, kindOf)).toEqual(["a#0", "b#0", "c#0"]);
	});
});
