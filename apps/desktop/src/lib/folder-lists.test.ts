import { describe, expect, test } from "bun:test";
import { QueryClient } from "@tanstack/react-query";

import { backInWindow, folderChanged } from "./folder-lists";
import { keys } from "./keys";

const LISTS = [
	keys.content,
	keys.custom,
	keys.huds,
	keys.modUpdates,
	keys.servers,
];

function oldAfter(act: (client: QueryClient) => void) {
	const client = new QueryClient();
	for (const key of LISTS) {
		client.setQueryData(key, []);
	}
	act(client);
	const old = LISTS.filter((key) => client.getQueryState(key)?.isInvalidated);
	client.clear();
	return old;
}

describe("folder lists", () => {
	test("changed files make every list of the folder old", () => {
		expect(oldAfter(folderChanged)).toEqual([
			keys.content,
			keys.custom,
			keys.huds,
			keys.modUpdates,
		]);
	});

	test("another window does too, but GameBanana isn't asked again", () => {
		expect(oldAfter(backInWindow)).toEqual([
			keys.content,
			keys.custom,
			keys.huds,
		]);
	});
});
