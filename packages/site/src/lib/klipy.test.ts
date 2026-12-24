/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import { isIdempotencyKey } from "@hype/contracts/idempotency";
import { MEDIA_UPLOAD_LIMITS } from "@hype/contracts/media-uploads";

import { findGifs, gifCustomer, gifPageOf, shareGif } from "./klipy";

const HOST = "https://static.klipy.com/ii/";
const file = (name: string, changes: object = {}) => ({
	height: 100,
	size: 1000,
	url: `${HOST}${name}`,
	width: 200,
	...changes,
});
const entry = (id: number, sizes: object, changes: object = {}) => ({
	file: sizes,
	id,
	slug: `gif-${id}`,
	title: ` GIF ${id} `,
	type: "gif",
	...changes,
});
const answer = (data: unknown[], changes: object = {}) => ({
	data: { current_page: 1, data, has_next: false, per_page: 24, ...changes },
	result: true,
});

const FULL = {
	hd: { gif: file("hd.gif"), webp: file("hd.webp") },
	md: {
		gif: file("md.gif"),
		jpg: file("md.jpg"),
		webp: file("md.webp?a=1&b=2"),
	},
	sm: { gif: file("sm.gif"), jpg: file("sm.jpg"), webp: file("sm.webp") },
	xs: { gif: file("xs.gif"), webp: file("xs.webp") },
};

describe("gifPageOf", () => {
	test("takes a middle size for the post and a small one for the grid", () => {
		expect(gifPageOf(answer([entry(1, FULL)]))).toEqual({
			gifs: [
				{
					height: 100,
					id: "1",
					preview: `${HOST}sm.webp`,
					slug: "gif-1",
					still: `${HOST}sm.jpg`,
					title: "GIF 1",
					// Letter for letter: its parameters are KLIPY's.
					url: `${HOST}md.webp?a=1&b=2`,
					width: 200,
				},
			],
			nextPage: null,
		});
	});

	test("keeps KLIPY's order and says where the next page is", () => {
		const page = gifPageOf(
			answer([entry(3, FULL), entry(1, FULL), entry(2, FULL)], {
				current_page: 4,
				has_next: true,
			})
		);
		expect(page?.gifs.map(({ id }) => id)).toEqual(["3", "1", "2"]);
		expect(page?.nextPage).toBe(5);
	});

	test("takes no file of another host or over the size of an upload", () => {
		const elsewhere = { url: "https://example.com/a.webp" };
		const large = { size: MEDIA_UPLOAD_LIMITS.animatedBytes + 1 };
		const page = gifPageOf(
			answer([
				entry(1, { md: { webp: file("a", elsewhere) } }),
				entry(2, { md: { webp: file("b", large) }, sm: FULL.sm }),
				entry(3, { md: { webp: file("c", { size: undefined }) } }),
				entry(4, {}),
				null,
			])
		);
		expect(page?.gifs.map(({ url }) => url)).toEqual([`${HOST}sm.webp`]);
	});

	test("does without a still frame, a name and a slug", () => {
		const bare = { slug: undefined, title: undefined };
		const page = gifPageOf(
			answer([entry(1, { md: { gif: file("md.gif") } }, bare)])
		);
		expect(page?.gifs[0]).toMatchObject({
			preview: `${HOST}md.gif`,
			slug: null,
			still: null,
			title: "",
		});
	});

	test("anything else is no answer", () => {
		for (const other of [null, "no", {}, { result: false }, { result: true }]) {
			expect(gifPageOf(other)).toBeNull();
		}
	});
});

const ASKING = { customer: "some-code", key: "a/key" };

describe("findGifs", () => {
	/** What was asked, with `reply` as KLIPY's answer. */
	const ask = async (q: string, reply = Response.json(answer([]))) => {
		const calls: { init: RequestInit; url: URL }[] = [];
		await findGifs({ ...ASKING, page: 2, q }, (input, init) => {
			calls.push({ init, url: new URL(input) });
			return Promise.resolve(reply);
		});
		return calls;
	};

	test("asks for trending GIFs with the strict filter, and keeps nothing", async () => {
		const [call] = await ask("");
		expect(call?.url.origin).toBe("https://api.klipy.com");
		expect(call?.url.pathname).toBe("/api/v1/a%2Fkey/gifs/trending");
		expect(Object.fromEntries(call?.url.searchParams ?? [])).toEqual({
			content_filter: "high",
			customer_id: "some-code",
			format_filter: "gif,webp,jpg",
			page: "2",
			per_page: "24",
		});
		expect(call?.init.cache).toBe("no-store");
		expect(call?.init.credentials).toBe("omit");
	});

	test("asks for a search with the same filter", async () => {
		const [call] = await ask("cat & dog");
		expect(call?.url.pathname).toBe("/api/v1/a%2Fkey/gifs/search");
		expect(call?.url.searchParams.get("q")).toBe("cat & dog");
		expect(call?.url.searchParams.get("content_filter")).toBe("high");
	});

	test("every failure reads the same and never shows the key", async () => {
		const replies = [
			() => Promise.resolve(new Response("no", { status: 429 })),
			() => Promise.resolve(new Response("not json")),
			() => Promise.resolve(Response.json({ result: false })),
			() => Promise.reject(new Error("a/key")),
		];
		for (const reply of replies) {
			// biome-ignore lint/performance/noAwaitInLoops: one case after another
			await expect(
				findGifs({ ...ASKING, page: 1, q: "" }, reply)
			).rejects.toThrow(
				"GIFs can't be loaded right now. Try again in a moment."
			);
		}
	});
});

describe("shareGif", () => {
	test("names the GIF, the search and the random code", async () => {
		const calls: { init: RequestInit; input: string }[] = [];
		await shareGif({ ...ASKING, q: "cat", slug: "a cat" }, (input, init) => {
			calls.push({ init, input });
			return Promise.resolve(Response.json({ result: true }));
		});
		expect(calls).toHaveLength(1);
		expect(calls[0]?.input).toBe(
			"https://api.klipy.com/api/v1/a%2Fkey/gifs/share/a%20cat"
		);
		expect(calls[0]?.init.method).toBe("POST");
		expect(JSON.parse(String(calls[0]?.init.body))).toEqual({
			customer_id: "some-code",
			q: "cat",
		});
	});

	test("nobody hears of a failure", async () => {
		await expect(
			shareGif({ ...ASKING, q: "", slug: "x" }, () =>
				Promise.reject(new Error("offline"))
			)
		).resolves.toBeUndefined();
	});
});

describe("gifCustomer", () => {
	test("is a random code, and the same one next time", () => {
		const kept = new Map<string, string>();
		const storage = () => ({
			getItem: (key: string) => kept.get(key) ?? null,
			setItem: (key: string, value: string) => {
				kept.set(key, value);
			},
		});
		const code = gifCustomer(storage);
		expect(isIdempotencyKey(code)).toBe(true);
		expect([...kept.values()]).toEqual([code]);
		expect(gifCustomer(storage)).toBe(code);
	});

	test("without storage it stays the same for the visit", () => {
		const off = () => {
			throw new Error("switched off");
		};
		expect(isIdempotencyKey(gifCustomer(off))).toBe(true);
		expect(gifCustomer(off)).toBe(gifCustomer(off));
	});
});
