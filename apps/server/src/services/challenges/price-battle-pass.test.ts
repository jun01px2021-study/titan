// The battle pass packs get their gem price once (#190, #751): Destruction
// and its Acts, nothing else, and staff can change it after. Against the
// local replica set (throwaway database).
import {
	afterAll,
	beforeAll,
	beforeEach,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import { ChallengeCategoryModel, ChallengeSetModel, mongoose } from "@hype/db";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";
import {
	ACT_PRICE,
	PASS_PRICE,
	PRICE_BATTLE_PASS_ID,
	passPrice,
	priceBattlePassOnce,
	resetPriceBattlePassMemo,
} from "./price-battle-pass";

setDefaultTimeout(60_000);

const markers = () =>
	mongoose.connection.collection<{ _id: string; priced: unknown[] }>(
		"data_migrations"
	);

beforeAll(async () => {
	await mongoose.connect(SERVER_TEST_DB_URL);
	await resetTestDatabase();
	await Promise.all(
		[ChallengeCategoryModel, ChallengeSetModel].map((m) =>
			m.createCollection().then(() => m.syncIndexes())
		)
	);
});

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

beforeEach(async () => {
	await Promise.all([
		ChallengeCategoryModel.collection.deleteMany({}),
		ChallengeSetModel.collection.deleteMany({}),
		markers().deleteMany({}),
	]);
	resetPriceBattlePassMemo();
});

async function makeSets(category: string, names: string[], enabled = true) {
	const { _id } = await ChallengeCategoryModel.create({
		enabled: true,
		name: category,
	});
	await ChallengeSetModel.insertMany(
		names.map((name) => ({ categoryId: _id, enabled, name }))
	);
}

const priceOf = async (name: string) =>
	(await ChallengeSetModel.findOne({ name }).lean())?.gemPrice ?? 0;

test("Destruction and its Acts have a price, other names none", () => {
	expect(passPrice("Destruction")).toBe(PASS_PRICE);
	expect(passPrice("Act I")).toBe(ACT_PRICE);
	expect(passPrice("Act IV: The End")).toBe(ACT_PRICE);
	expect(passPrice("Total Destruction")).toBeNull();
	expect(passPrice("Action Movie")).toBeNull();
});

test("prices the group's packs once and leaves the rest alone", async () => {
	await makeSets("Tour of Destruction", ["Destruction", "Act I", "Act II"]);
	await makeSets("Weekly Challenges", ["Act III"]);
	await ChallengeSetModel.updateOne(
		{ name: "Act II" },
		{ $set: { gemPrice: 750 } }
	);
	const priced = await priceBattlePassOnce();
	expect(priced?.map((p) => p.name).sort()).toEqual(["Act I", "Destruction"]);
	expect(await priceOf("Destruction")).toBe(PASS_PRICE);
	expect(await priceOf("Act I")).toBe(ACT_PRICE);
	// A price staff chose stays, and so does a pack of another group.
	expect(await priceOf("Act II")).toBe(750);
	expect(await priceOf("Act III")).toBe(0);
	const marker = await markers().findOne({ _id: PRICE_BATTLE_PASS_ID });
	expect(marker?.priced).toHaveLength(2);

	// Staff make one free again: the step does not come back.
	await ChallengeSetModel.updateOne(
		{ name: "Act I" },
		{ $set: { gemPrice: 0 } }
	);
	resetPriceBattlePassMemo();
	expect(await priceBattlePassOnce()).toBeNull();
	expect(await priceOf("Act I")).toBe(0);
});
