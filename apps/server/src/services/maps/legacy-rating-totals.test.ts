// The recount of the maps' rating totals from the ratings themselves: a dry
// run writes nothing, a second run changes nothing, totals never go down,
// and the undo takes out exactly what the recount added.
// Runs on the test database only; never on prod.
//   cd apps/server && bun src/scripts/test-run.ts bun test --isolate src/services/maps/legacy-rating-totals.test.ts
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";

const { MapEntryModel, MapRatingModel, mongoose } = await import("@hype/db");
const { recountMapRatingTotals, undoMapRatingTotals } = await import(
	"./legacy-rating-totals"
);

const steamId = (n: number) => `7656119800000000${n}`;

const ZERO = { count: 0, distribution: [0, 0, 0, 0, 0], sum: 0 };

const REPORT = {
	added: 4,
	ahead: 1,
	changed: 2,
	ratings: 8,
	unchanged: 1,
	unlisted: { maps: 1, ratings: 1 },
};

const entry = (name: string) => MapEntryModel.collection.findOne({ name });
const totals = async (name: string) => (await entry(name))?.rating;

/** Old ratings as the migration writes them; `stars` null: only the menu was answered. */
const rate = (mapName: string, stars: (number | null)[]) =>
	MapRatingModel.collection.insertMany(
		stars.map((s, i) => ({
			mapName,
			prompt: "ask",
			source: "game",
			stars: s,
			steamId: steamId(i + 1),
		}))
	);

beforeAll(async () => {
	await mongoose.connect(SERVER_TEST_DB_URL);
	await resetTestDatabase(mongoose.connection, [MapEntryModel, MapRatingModel]);
}, 120_000);

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

beforeEach(async () => {
	await MapRatingModel.collection.deleteMany({});
	await MapEntryModel.collection.deleteMany({});
	await MapEntryModel.collection.insertMany([
		// one of its three ratings is counted
		{
			name: "cp_badlands",
			rating: { count: 1, distribution: [0, 0, 0, 0, 1], sum: 5 },
		},
		// an entry without any totals yet
		{ name: "pl_upward" },
		// right already
		{
			name: "koth_right",
			rating: { count: 1, distribution: [0, 0, 1, 0, 0], sum: 3 },
		},
		// counts a rating no row stands for
		{
			name: "koth_ahead",
			rating: { count: 2, distribution: [0, 0, 0, 2, 0], sum: 8 },
		},
		{ name: "koth_unrated", rating: ZERO },
	]);
	await rate("cp_badlands", [5, 5, 2, null]);
	await rate("pl_upward", [4, 1]);
	await rate("koth_right", [3]);
	await rate("koth_ahead", [4]);
	await rate("koth_noentry", [1]);
});

describe("recountMapRatingTotals", () => {
	test("a dry run counts like a real run and writes nothing", async () => {
		const read = () =>
			MapEntryModel.collection.find({}).sort({ name: 1 }).toArray();
		const before = await read();
		expect(await recountMapRatingTotals({ dryRun: true })).toEqual({
			...REPORT,
			dryRun: true,
		});
		expect(await read()).toEqual(before);
		expect(await recountMapRatingTotals()).toEqual({
			...REPORT,
			dryRun: false,
		});
	});

	test("totals become what the rows say, and never go down", async () => {
		await recountMapRatingTotals();
		expect(await totals("cp_badlands")).toEqual({
			count: 3,
			distribution: [0, 1, 0, 0, 2],
			sum: 12,
		});
		expect(await totals("pl_upward")).toEqual({
			count: 2,
			distribution: [1, 0, 0, 1, 0],
			sum: 5,
		});
		expect(await totals("koth_ahead")).toEqual({
			count: 2,
			distribution: [0, 0, 0, 2, 0],
			sum: 8,
		});
		expect(await totals("koth_unrated")).toEqual(ZERO);
		expect(await entry("koth_noentry")).toBeNull();
	});

	test("a second run changes nothing", async () => {
		await recountMapRatingTotals();
		const before = await entry("cp_badlands");
		expect(await recountMapRatingTotals()).toMatchObject({
			added: 0,
			changed: 0,
			unchanged: 3,
		});
		expect(await entry("cp_badlands")).toEqual(before);
	});
});

describe("undoMapRatingTotals", () => {
	test("takes out what the recount added and keeps ratings made since", async () => {
		await recountMapRatingTotals();
		// a rating made after the recount
		await MapEntryModel.collection.updateOne(
			{ name: "cp_badlands" },
			{
				$inc: {
					"rating.count": 1,
					"rating.distribution.3": 1,
					"rating.sum": 4,
				},
			}
		);
		const counts = { maps: 2, removed: 4 };
		expect(await undoMapRatingTotals({ dryRun: true })).toEqual({
			...counts,
			dryRun: true,
		});
		expect(await totals("pl_upward")).toMatchObject({ count: 2 });
		expect(await undoMapRatingTotals()).toEqual({ ...counts, dryRun: false });
		expect(await totals("cp_badlands")).toEqual({
			count: 2,
			distribution: [0, 0, 0, 1, 1],
			sum: 9,
		});
		expect(await totals("pl_upward")).toEqual(ZERO);
		expect(await undoMapRatingTotals()).toEqual({
			dryRun: false,
			maps: 0,
			removed: 0,
		});
	});

	test("an undone recount can run again", async () => {
		await recountMapRatingTotals();
		await undoMapRatingTotals();
		expect(await recountMapRatingTotals()).toEqual({
			...REPORT,
			dryRun: false,
		});
	});
});
