// Collection validators against a real replica set (own database): balance
// floors hold for every write path, also raw `$inc` that skips Mongoose.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";

import { createDb, mongoose } from "../index";
import { LedgerEntryModel, ProfileModel } from "../models/core";
import { testDatabaseUrl } from "../testing";
import { applyCollectionValidators } from "./validators";
import { debit } from "./wallet";

const DATABASE_URL = testDatabaseUrl(
	"db_validators",
	process.env.DB_TEST_DATABASE_URL
);

const dropTestDb = async () => {
	const { name } = mongoose.connection;
	if (!name.startsWith("hype_test")) {
		throw new Error(`Refusing to drop non-test database ${name}`);
	}
	await mongoose.connection.dropDatabase();
};

const FAILED_VALIDATION = 121;
let seq = 0;
async function makeProfile(balances: Record<string, number> = {}) {
	seq += 1;
	const userId = new mongoose.Types.ObjectId();
	await ProfileModel.create({
		steamId: String(76_561_197_960_365_728n + BigInt(seq)),
		userId,
		...balances,
	});
	return userId;
}

beforeAll(async () => {
	await createDb({ DATABASE_URL }, { autoCreate: false, autoIndex: false });
	await dropTestDb();
	await Promise.all([
		ProfileModel.createIndexes(),
		LedgerEntryModel.createIndexes(),
	]);
	// Applying twice is a no-op (boot runs it on every start).
	expect(await applyCollectionValidators()).toEqual([]);
	expect(await applyCollectionValidators()).toEqual([]);
}, 120_000);

afterAll(async () => {
	await dropTestDb();
	await mongoose.disconnect();
});

describe("profile balance floors", () => {
	test("a raw $inc below zero fails for every currency", async () => {
		const userId = await makeProfile({
			credits: 100,
			gems: 5,
			luckycoins: 5,
			tickets: 5,
			tokens: 5,
		});
		for (const field of [
			"credits",
			"gems",
			"luckycoins",
			"tickets",
			"tokens",
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: one currency at a time
			const error = await ProfileModel.collection
				.updateOne({ userId }, { $inc: { [field]: -1000 } })
				.catch((e: unknown) => e);
			expect((error as { code?: number }).code).toBe(FAILED_VALIDATION);
		}
		const after = await ProfileModel.findOne({ userId }).lean();
		expect(after?.credits).toBe(100);
		expect(after?.gems).toBe(5);
		// Down to exactly zero is fine.
		await ProfileModel.collection.updateOne(
			{ userId },
			{ $inc: { credits: -100 } }
		);
		expect((await ProfileModel.findOne({ userId }).lean())?.credits).toBe(0);
	});

	test("parallel raw decrements never take a balance below zero", async () => {
		const userId = await makeProfile({ gems: 50 });
		const results = await Promise.allSettled(
			Array.from({ length: 10 }, () =>
				ProfileModel.collection.updateOne({ userId }, { $inc: { gems: -20 } })
			)
		);
		const ok = results.filter((r) => r.status === "fulfilled").length;
		expect(ok).toBe(2);
		expect((await ProfileModel.findOne({ userId }).lean())?.gems).toBe(10);
	});

	test("the wallet still debits to zero and refuses to overdraw", async () => {
		const userId = await makeProfile({ tokens: 30 });
		await debit(userId, "tokens", 30, { reason: "test.debit" });
		await expect(
			debit(userId, "tokens", 1, { reason: "test.debit" })
		).rejects.toThrow();
		expect((await ProfileModel.findOne({ userId }).lean())?.tokens).toBe(0);
	});

	test("a legacy profile that is already negative stays writable", async () => {
		const userId = new mongoose.Types.ObjectId();
		await ProfileModel.collection.insertOne(
			{ credits: -5, steamId: "76561197960999999", userId },
			{ bypassDocumentValidation: true }
		);
		await ProfileModel.collection.updateOne(
			{ userId },
			{ $set: { customTitle: "x" } }
		);
		const row = await ProfileModel.findOne({ userId }).lean();
		expect(row?.customTitle).toBe("x");
		expect(row?.credits).toBe(-5);
	});
});
