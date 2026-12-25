import { afterEach, describe, expect, test } from "bun:test";

import { catalogFiles } from "../src/asset-list";
import { AssetError, fetchDataFile, iconUrl } from "../src/assets";

const realFetch = globalThis.fetch;
afterEach(() => {
	globalThis.fetch = realFetch;
});

/** Serves these files and 404 for the rest; answers the addresses asked. */
function serve(files: Record<string, unknown>): string[] {
	const asked: string[] = [];
	globalThis.fetch = ((url: string) => {
		asked.push(url);
		return Promise.resolve(
			url in files
				? Response.json(files[url])
				: new Response("missing", { status: 404 })
		);
	}) as typeof fetch;
	return asked;
}

describe("item data files", () => {
	test("the published file answers first, and once a page", async () => {
		const asked = serve({ "/api/tf2-data/files/first.json": { from: "api" } });
		const read = () => fetchDataFile<unknown>("/assets/tf", "first.json");
		expect(await Promise.all([read(), read()])).toEqual([
			{ from: "api" },
			{ from: "api" },
		]);
		expect(asked).toEqual(["/api/tf2-data/files/first.json"]);
	});

	test("the asset folder's copy answers when that fails", async () => {
		const asked = serve({ "/assets/tf/second.json": { from: "assets" } });
		expect(await fetchDataFile<unknown>("/assets/tf", "second.json")).toEqual({
			from: "assets",
		});
		expect(asked).toEqual([
			"/api/tf2-data/files/second.json",
			"/assets/tf/second.json",
		]);
	});

	test("a file nobody has says 404", async () => {
		serve({});
		const failed = await fetchDataFile("/assets/tf", "third.json").catch(
			(error: unknown) => error
		);
		expect(failed).toBeInstanceOf(AssetError);
		expect((failed as AssetError).status).toBe(404);
	});

	test("another base asks only its own files", async () => {
		const asked = serve({ "/elsewhere/fourth.json": 1 });
		expect(await fetchDataFile<number>("/elsewhere", "fourth.json")).toBe(1);
		expect(asked).toEqual(["/elsewhere/fourth.json"]);
	});
});

describe("pictures", () => {
	test("an icon path is in the asset folder, a full address stays", () => {
		expect(iconUrl("/assets/tf", "backpack/hat")).toBe(
			"/assets/tf/icons/backpack/hat.webp"
		);
		expect(iconUrl("/assets/tf", "https://media.example/tf2/hat.png")).toBe(
			"https://media.example/tf2/hat.png"
		);
	});

	test("a picture of the site itself stays as it is", () => {
		expect(iconUrl("/assets/tf", "/art/items/dance.webp")).toBe(
			"/art/items/dance.webp"
		);
	});

	test("an item with no 3D model yet asks for none", () => {
		const items = {
			"40000": {
				i: "https://media.example/tf2/hat.png",
				m: "player/items/new_hat",
				n: "New Hat",
				nm: 1 as const,
				s: "cosmetic",
			},
		};
		expect(
			catalogFiles("/assets/tf", { class: "scout", items, stock: {}, v: 1 })
		).toEqual([]);
	});
});
