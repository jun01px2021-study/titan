import { describe, expect, test } from "bun:test";
import { LIST_MEMORY_PREFIX } from "@hype/ui/lib/list-memory";

import { SERVER_LIST } from "./server-list-memory";

const KEY = `${LIST_MEMORY_PREFIX}servers`;

function storage(entries: Record<string, string> = {}) {
	const kept = new Map(Object.entries(entries));
	return {
		getItem: (key: string) => kept.get(key) ?? null,
		kept,
		setItem: (key: string, value: string) => {
			kept.set(key, value);
		},
	};
}

describe("what the server list remembers", () => {
	test("filters and order come back", () => {
		const store = storage();
		SERVER_LIST.save({ kind: "mvm", players: true }, store);
		SERVER_LIST.save({ sort: "ping" }, store);
		expect(SERVER_LIST.read(store)).toEqual({
			kind: "mvm",
			players: true,
			sort: "ping",
		});
	});

	test("an order saved before this carries over", () => {
		const store = storage({ "hype:servers:sort": "players" });
		expect(SERVER_LIST.read(store)).toEqual({ sort: "players" });
	});

	test("Reset forgets everything, also the order from before", () => {
		const store = storage({ "hype:servers:sort": "players" });
		SERVER_LIST.reset(store);
		expect(SERVER_LIST.read(store)).toEqual({});
	});

	test("what is no longer a choice is left out", () => {
		const store = storage({
			[KEY]: JSON.stringify({ kind: "gone", room: "maybe", sort: "name" }),
		});
		expect(SERVER_LIST.read(store)).toEqual({ sort: "name" });
	});

	test("?favourites=1 wins for a visit; ?connect= is not about the list", () => {
		const link = new URLSearchParams("connect=a%3A1&favourites=1");
		expect(SERVER_LIST.fromLink(link)).toEqual({ favourites: true });
		expect(
			SERVER_LIST.fromLink(new URLSearchParams("connect=a%3A1"))
		).toBeNull();
	});
});
