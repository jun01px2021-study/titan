/// <reference types="bun" />
// Selling an item from its window asked for that item three more times, and
// each time it was "not found" (#2199).
import { describe, expect, test } from "bun:test";
import { QueryClient, QueryObserver } from "@tanstack/react-query";

import { refreshInventory } from "./refresh-inventory";

const LIST = ["inventory", "list"];
const SOLD = ["inventory", "item", "sold"];
const UPGRADES = [...SOLD, "upgrades"];
const OTHER = ["inventory", "item", "other"];

/** A page that shows all four; `read` is what it asked for since it opened. */
function openPage() {
	const client = new QueryClient();
	const read: string[] = [];
	const stops = [LIST, SOLD, UPGRADES, OTHER].map((queryKey) => {
		client.setQueryData(queryKey, "shown");
		return new QueryObserver(client, {
			queryFn: () => {
				read.push(queryKey.join("/"));
				return "shown";
			},
			queryKey,
			staleTime: Number.POSITIVE_INFINITY,
		}).subscribe(() => undefined);
	});
	return {
		client,
		close: () => {
			for (const stop of stops) {
				stop();
			}
			client.clear();
		},
		read,
	};
}

describe("the inventory after a change", () => {
	test("an item that is gone is not read again, the rest is", async () => {
		const page = openPage();
		await refreshInventory(page.client, "sold");
		expect(page.read.sort()).toEqual([
			"inventory/item/other",
			"inventory/list",
		]);
		// Opened once more, it is read first.
		expect(page.client.getQueryState(SOLD)?.isInvalidated).toBe(true);
		expect(page.client.getQueryState(UPGRADES)?.isInvalidated).toBe(true);
		page.close();
	});

	test("without one, everything is read again", async () => {
		const page = openPage();
		await refreshInventory(page.client);
		expect(page.read).toHaveLength(4);
		page.close();
	});
});
