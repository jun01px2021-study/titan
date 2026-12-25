/// <reference types="bun" />
// A change shows before its save has ended, and only a failed one goes back
// (#1533).
import { describe, expect, test } from "bun:test";
import { MutationObserver, QueryClient } from "@tanstack/react-query";

import {
	changeLists,
	changeRows,
	instantSave,
	instantView,
	instantViews,
	showNow,
} from "./instant-save";

const KEY = ["list"];
const add = (word: string) => (data: unknown) => [...(data as string[]), word];
const setup = () => {
	const client = new QueryClient();
	client.setQueryData(KEY, ["a"]);
	return { client, now: () => client.getQueryData<string[]>(KEY) };
};

describe("showNow", () => {
	test("shows the change at once and keeps it once saved", () => {
		const { client, now } = setup();
		const end = showNow(client, KEY, add("b"));
		expect(now()).toEqual(["a", "b"]);
		end(add("b"));
		expect(now()).toEqual(["a", "b"]);
	});

	test("a failed save goes back", () => {
		const { client, now } = setup();
		showNow(client, KEY, add("b"))();
		expect(now()).toEqual(["a"]);
	});

	test("a failed save leaves a newer change on screen", () => {
		const { client, now } = setup();
		const first = showNow(client, KEY, add("b"));
		const second = showNow(client, KEY, add("c"));
		first();
		expect(now()).toEqual(["a", "c"]);
		second(add("c"));
		expect(now()).toEqual(["a", "c"]);
	});

	test("the server's answer replaces what was shown", () => {
		const { client, now } = setup();
		showNow(client, KEY, add("random"))(add("rolled"));
		expect(now()).toEqual(["a", "rolled"]);
	});

	test("data that is not loaded stays not loaded", () => {
		const client = new QueryClient();
		showNow(client, KEY, add("b"))(add("b"));
		expect(client.getQueryData(KEY)).toBeUndefined();
	});
});

describe("instantSave", () => {
	const saving = (
		client: QueryClient,
		save: (word: string) => Promise<string>,
		more: { reason?: () => string; refresh?: () => void } = {}
	) =>
		new MutationObserver(
			client,
			instantSave<string, string>(client, {
				failed: (word) => `"${word}" is not on the list`,
				refresh: () => undefined,
				save,
				scope: ["list"],
				views: [
					instantView<string[], string, string>({
						queryKey: KEY,
						saved: (list, _word, answer) => [...list, answer],
						show: (list, word) => [...list, word],
					}),
				],
				...more,
			})
		);

	test("shows the change while it saves, then the server's answer", async () => {
		const { client, now } = setup();
		const seen: unknown[] = [];
		const save = (word: string) => {
			seen.push(now());
			return Promise.resolve(`${word}!`);
		};
		await saving(client, save).mutate("b");
		expect(seen).toEqual([["a", "b"]]);
		expect(now()).toEqual(["a", "b!"]);
	});

	test("a failed save goes back, reloads and asks for its own words", async () => {
		const { client, now } = setup();
		let asked = 0;
		let reloads = 0;
		const save = () => Promise.reject(new Error("no"));
		const observer = saving(client, save, {
			reason: () => {
				asked += 1;
				return "The list is full.";
			},
			refresh: () => {
				reloads += 1;
			},
		});
		await expect(observer.mutate("b")).rejects.toThrow("no");
		expect(now()).toEqual(["a"]);
		expect([asked, reloads]).toEqual([1, 1]);
	});

	test("reloads once, after the last of quick taps", async () => {
		const { client, now } = setup();
		let reloads = 0;
		const observer = saving(client, (word) => Promise.resolve(word), {
			refresh: () => {
				reloads += 1;
			},
		});
		await Promise.all([observer.mutate("b"), observer.mutate("c")]);
		expect(now()).toEqual(["a", "b", "c"]);
		expect(reloads).toBe(1);
	});
});

describe("lists", () => {
	interface Row {
		id: number;
		on: boolean;
	}
	const items: Row[] = [
		{ id: 1, on: false },
		{ id: 2, on: false },
	];
	const isTwo = (row: Row) => row.id === 2;
	const turnOn = (row: Row) => ({ ...row, on: true });

	test("changes one row, on a plain list and on loaded pages", () => {
		const changed = [items[0], { id: 2, on: true }];
		expect(changeRows({ items, total: 2 }, isTwo, turnOn)).toEqual({
			items: changed as Row[],
			total: 2,
		});
		const pages = { pageParams: [null], pages: [{ items }] };
		expect(changeRows(pages, isTwo, turnOn)).toEqual({
			pageParams: [null],
			pages: [{ items: changed as Row[] }],
		});
	});

	test("null takes the row out, other data stays as it is", () => {
		expect(changeRows({ items }, isTwo, () => null)).toEqual({
			items: [items[0] as Row],
		});
		const count = { unread: 3 };
		expect(changeRows(count, isTwo, () => null)).toBe(count);
	});

	test("an answered row changes in every loaded filter of its list", () => {
		const { client } = setup();
		client.setQueryData(["rows", "all"], { items });
		client.setQueryData(["rows", "two"], { items: [items[1]] });
		client.setQueryData(["rows", "count"], 2);
		client.setQueryData(["other"], { items });
		changeLists<Row>(client, ["rows"], isTwo, () => null);
		expect(client.getQueryData<unknown>(["rows", "all"])).toEqual({
			items: [items[0]],
		});
		expect(client.getQueryData<unknown>(["rows", "two"])).toEqual({
			items: [],
		});
		expect(client.getQueryData<unknown>(["rows", "count"])).toBe(2);
		expect(client.getQueryData<unknown>(["other"])).toEqual({ items });
	});

	test("finds every loaded filter of a list", () => {
		const { client } = setup();
		client.setQueryData(["list", "red"], ["r"]);
		client.setQueryData(["other"], ["o"]);
		const views = instantViews<string[], string>(client, KEY, {
			show: (list, word) => [...list, word],
		});
		expect(views.map((view) => view.queryKey)).toEqual([
			["list"],
			["list", "red"],
		]);
	});
});
