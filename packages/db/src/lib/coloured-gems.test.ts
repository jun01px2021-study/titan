// The two doors of the wallet (#184): coloured gems and the other currencies
// never meet in one change, against a real replica set (own database).
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";

import { createDb, mongoose } from "../index";
import { LedgerEntryModel, ProfileModel } from "../models/core";
import { testDatabaseUrl } from "../testing";
import {
	applyColouredGems,
	applyDeltas,
	type Currency,
	credit,
	debit,
	InsufficientFunds,
	transfer,
} from "./wallet";

const DATABASE_URL = testDatabaseUrl(
	"db_coloured_gems",
	process.env.DB_TEST_DATABASE_URL
);

const dropTestDb = async () => {
	const { name } = mongoose.connection;
	if (!name.startsWith("hype_test")) {
		throw new Error(`Refusing to drop non-test database ${name}`);
	}
	await mongoose.connection.dropDatabase();
};

const START = {
	credits: 500,
	gems: 40,
	gemsWithdrawable: 25,
	luckycoins: 9,
	redgems: 30,
	tickets: 2,
};
const options = { reason: "test.coloured" };

let seq = 0;
async function makeProfile() {
	seq += 1;
	const userId = new mongoose.Types.ObjectId();
	await ProfileModel.create({
		steamId: String(76_561_197_960_265_728n + BigInt(seq)),
		userId,
		...START,
	});
	return userId;
}
const profileOf = (userId: mongoose.Types.ObjectId) =>
	ProfileModel.findOne({ userId }).lean();

beforeAll(async () => {
	await createDb({ DATABASE_URL }, { autoCreate: false, autoIndex: false });
	await dropTestDb();
	await Promise.all([
		ProfileModel.createIndexes(),
		LedgerEntryModel.createIndexes(),
	]);
}, 120_000);

afterAll(async () => {
	await dropTestDb();
	await mongoose.disconnect();
});

beforeEach(async () => {
	await LedgerEntryModel.deleteMany({});
});

describe("coloured gems in the wallet", () => {
	test("a change touches coloured gems only, with a ledger row for each", async () => {
		const userId = await makeProfile();
		expect(
			await applyColouredGems(userId, { bluegems: 4, redgems: -12 }, options)
		).toEqual({ bluegems: 4, greengems: 0, redgems: 18, yellowgems: 0 });
		expect(await profileOf(userId)).toMatchObject({
			...START,
			bluegems: 4,
			redgems: 18,
		});
		const rows = await LedgerEntryModel.find({ userId })
			.sort({ currency: 1 })
			.lean();
		expect(
			rows.map((row) => [row.currency, row.delta, row.balanceAfter])
		).toEqual([
			["bluegems", 4, 4],
			["redgems", -12, 18],
		]);
	});

	test("each door refuses the currencies of the other", async () => {
		const [userId, other] = [await makeProfile(), await makeProfile()];
		// A caller could still pass a name that came from a request.
		const red = "redgems" as Currency;
		const refused = { code: "INVALID_CURRENCY" };
		for (const attempt of [
			() => applyDeltas(userId, { gems: 1, [red]: -3 }, options),
			() => credit(userId, red, 3, options),
			() => debit(userId, red, 3, options),
			() => transfer(userId, other, red, 3, options),
			() =>
				applyColouredGems(userId, { gems: 1, redgems: -3 } as never, options),
			() => applyColouredGems(userId, { credits: 1 } as never, options),
			() => applyColouredGems(userId, { luckycoins: 1 } as never, options),
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: one attempt at a time
			await expect(attempt()).rejects.toMatchObject(refused);
		}
		expect(await profileOf(userId)).toMatchObject(START);
		expect(await LedgerEntryModel.countDocuments({ userId })).toBe(0);
	});

	test("two debits at once never go below 0", async () => {
		const userId = await makeProfile();
		const results = await Promise.allSettled([
			applyColouredGems(userId, { redgems: -20 }, options),
			applyColouredGems(userId, { redgems: -20 }, options),
		]);
		const failed = results.flatMap((r) =>
			r.status === "rejected" ? [r.reason] : []
		);
		expect(failed).toHaveLength(1);
		expect(failed[0]).toBeInstanceOf(InsufficientFunds);
		expect((await profileOf(userId))?.redgems).toBe(10);
	});
});
