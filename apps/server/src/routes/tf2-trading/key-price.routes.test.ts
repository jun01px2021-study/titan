// What a key trades for over HTTP (GET /api/tf2/trading/key-price, #844).
import { beforeEach, describe, expect, test } from "bun:test";

import { specKey } from "@hype/contracts/tf2-trading/item-spec";
import {
	type KeyPrice,
	keyPriceSchema,
} from "@hype/contracts/tf2-trading/key-price";

import {
	call,
	DEFINDEX,
	db,
	expectError,
	expectShape,
	ok,
	registerOutpostSuite,
} from "./testing/kit";

registerOutpostSuite();

// The suite empties the database once; a test must not find another one's row.
beforeEach(async () => {
	await db.Tf2ItemPriceModel.deleteMany({});
});

const HOUR_MS = 3_600_000;
const spec = { defindex: DEFINDEX.key, quality: "unique" } as const;

const read = async () =>
	expectShape(
		keyPriceSchema,
		await ok<KeyPrice>(await call("GET", "/key-price"))
	);

/** The key's row, last answered this many hours ago. */
const priced = (hoursAgo: number) => {
	const fetchedAt = new Date(Date.now() - hoursAgo * HOUR_MS);
	return db.Tf2ItemPriceModel.create({
		expiresAt: new Date(Date.now() + 1000 * HOUR_MS),
		fetchedAt,
		key: specKey(spec),
		listings: 40,
		nextFetchAt: new Date(),
		priority: 0,
		scrap: 569,
		spec,
	}).then(() => fetchedAt);
};

describe("GET /key-price", () => {
	test("the stored price, its age and its source", async () => {
		const fetchedAt = await priced(2);
		const body = await read();
		expect(body.key).toEqual({
			listings: 40,
			scrap: 569,
			updatedAt: fetchedAt.toISOString(),
		});
		expect(body.source.url).toStartWith("https://backpack.tf/");
	});

	test("no price without a row, or with one days old", async () => {
		expect((await read()).key).toBeNull();
		await priced(100);
		expect((await read()).key).toBeNull();
	});

	test("takes no query", async () => {
		await expectError(
			await call("GET", "/key-price?defindex=5002"),
			400,
			"VALIDATION_ERROR"
		);
	});
});
