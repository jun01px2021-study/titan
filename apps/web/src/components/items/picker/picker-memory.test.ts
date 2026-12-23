/// <reference types="bun" />
import { expect, test } from "bun:test";

import { pickerList } from "./picker-memory";

const storeOf = (entries: Record<string, string>) => {
	const kept = new Map(Object.entries(entries));
	return {
		getItem: (key: string) => kept.get(key) ?? null,
		setItem: (key: string, value: string) => {
			kept.set(key, value);
		},
	};
};

test("a picker keeps its sort and filters under its name", () => {
	const store = storeOf({});
	const list = pickerList("withdraw");
	list.save({ quality: "Legendary", sort: "value-asc" }, store);
	expect(list.read(store)).toEqual({
		quality: "Legendary",
		sort: "value-asc",
	});
	expect(pickerList("loadout-item").read(store)).toEqual({});
});

test("what a picker kept before the shared memory still counts", () => {
	const store = storeOf({
		"titan.picker.withdraw":
			'{"cls":"Spy","sort":"cheapest","tradableOnly":true,"type":""}',
	});
	expect(pickerList("withdraw").read(store)).toEqual({
		cls: "Spy",
		tradableOnly: true,
		type: "",
	});
	expect(
		pickerList("withdraw").read(storeOf({ "titan.picker.withdraw": "no" }))
	).toEqual({});
});
