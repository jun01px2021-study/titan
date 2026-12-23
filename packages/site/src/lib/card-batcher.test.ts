import { describe, expect, test } from "bun:test";

import {
	PAGE_CARDS_MAX,
	type PageCard,
	type PageTarget,
	pageKey,
	pageOfKey,
} from "@hype/contracts/page-mentions";

import { cardBatcher } from "./card-batcher";

const giveaway = (ref: number): PageTarget => ({
	kind: "giveaway",
	ref: String(ref),
});

/** Answers every page as closed and keeps what was asked. */
function server(known: (key: string) => boolean = () => true) {
	const asked: string[][] = [];
	const read = cardBatcher((keys) => {
		asked.push(keys);
		return Promise.resolve(
			keys.filter(known).flatMap((key): PageCard[] => {
				const page = pageOfKey(key);
				return page ? [{ ...page, state: "closed" }] : [];
			})
		);
	}, 1);
	return { asked, read };
}

describe("cards of mentioned pages (#1757)", () => {
	test("a page of posts asks once, each page once", async () => {
		const { asked, read } = server();
		const cards = await Promise.all([1, 2, 1, 3].map((n) => read(giveaway(n))));
		expect(asked).toEqual([["giveaway:1", "giveaway:2", "giveaway:3"]]);
		expect(cards.map((card) => pageKey(card))).toEqual([
			"giveaway:1",
			"giveaway:2",
			"giveaway:1",
			"giveaway:3",
		]);
	});

	test("more pages than one request takes go in two", async () => {
		const { asked, read } = server();
		await Promise.all(
			Array.from({ length: PAGE_CARDS_MAX + 1 }, (_, n) => read(giveaway(n)))
		);
		expect(asked.map((keys) => keys.length)).toEqual([PAGE_CARDS_MAX, 1]);
	});

	test("a page the answer leaves out is not available", async () => {
		const { read } = server((key) => key !== "giveaway:2");
		expect((await read(giveaway(2))).state).toBe("gone");
	});

	test("the next moment asks again, also after a failure", async () => {
		let tries = 0;
		const read = cardBatcher((keys) => {
			tries += 1;
			if (tries === 1) {
				return Promise.reject(new Error("offline"));
			}
			return Promise.resolve(
				keys.map((): PageCard => ({ ...giveaway(1), state: "closed" }))
			);
		}, 1);
		await expect(read(giveaway(1))).rejects.toThrow("offline");
		expect((await read(giveaway(1))).state).toBe("closed");
	});
});
