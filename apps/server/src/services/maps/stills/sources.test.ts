import { afterEach, describe, expect, test } from "bun:test";

import { wikiContents, workshopScreenshots } from "./sources";

const realFetch = globalThis.fetch;
let asked: string[] = [];

/** Every request gets this answer; `asked` keeps the URLs. */
function answer(reply: () => Response) {
	asked = [];
	globalThis.fetch = ((input: Parameters<typeof fetch>[0]) => {
		asked.push(String(input));
		return Promise.resolve(reply());
	}) as typeof fetch;
}

afterEach(() => {
	globalThis.fetch = realFetch;
});

describe("wikiContents", () => {
	test("reads the text where MediaWiki 1.31 puts it", async () => {
		answer(() =>
			Response.json({
				batchcomplete: true,
				query: {
					pages: [
						{ missing: true, ns: 0, title: "No such page" },
						{
							ns: 0,
							pageid: 75,
							revisions: [
								{
									content: "{{Map infobox}}",
									contentformat: "text/x-wiki",
									contentmodel: "wikitext",
								},
							],
							title: "2Fort",
						},
					],
				},
			})
		);
		const contents = await wikiContents(["No such page", "2Fort"]);
		expect([...contents]).toEqual([["2Fort", "{{Map infobox}}"]]);
		expect(asked).toHaveLength(1);
		expect(asked[0]).not.toContain("rvslots");
	});

	test("throws when no page has text", async () => {
		answer(() =>
			Response.json({ query: { pages: [{ revisions: [{}], title: "2Fort" }] } })
		);
		await expect(wikiContents(["2Fort"])).rejects.toThrow("no text");
	});
});

describe("workshopScreenshots", () => {
	test("asks Steam nothing more after its first 429", async () => {
		answer(() => new Response("", { status: 429 }));
		await expect(workshopScreenshots("1")).rejects.toThrow("HTTP 429");
		await expect(workshopScreenshots("2")).rejects.toThrow("not asked");
		expect(asked).toHaveLength(1);
	});
});
