// Servers that stored the old spending limit follow the default again (#1902),
// once; a limit staff set on purpose stays. Against the local replica set
// (throwaway database).
import {
	afterAll,
	beforeAll,
	beforeEach,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import { GameServerModel, mongoose } from "@hype/db";
import { DEFAULT_BUDGETS } from "@hype/game-contract";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../../testing/db";
import {
	clearOldSpendLimitOnce,
	OLD_SPEND_LIMIT_CENTS,
	resetOldSpendLimitMemo,
} from "./old-spend-limit";
import { effectiveBudgets } from "./trust";

setDefaultTimeout(60_000);

const servers = () => GameServerModel.collection;
const markers = () => mongoose.connection.collection("data_migrations");

beforeAll(async () => {
	await mongoose.connect(SERVER_TEST_DB_URL);
	await resetTestDatabase();
	await GameServerModel.createCollection();
	await markers().insertOne({ at: new Date() });
});

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

beforeEach(async () => {
	await Promise.all([servers().deleteMany({}), markers().deleteMany({})]);
	resetOldSpendLimitMemo();
});

async function addServer(budgets: Record<string, number>) {
	const { insertedId } = await servers().insertOne({
		address: `127.0.0.1:${27_000 + Math.floor(Math.random() * 30_000)}`,
		budgets,
	});
	return insertedId;
}

const budgetsOf = async (id: unknown) =>
	(await servers().findOne({ _id: id as never }))?.budgets;

test("the old stored limit goes and the server follows the default", async () => {
	const old = await addServer({ creditsSpentCents: OLD_SPEND_LIMIT_CENTS });
	expect(await clearOldSpendLimitOnce()).toEqual([String(old)]);
	expect(await budgetsOf(old)).toEqual({});
	expect(effectiveBudgets("official", await budgetsOf(old))).toEqual(
		DEFAULT_BUDGETS.official
	);
});

test("other stored limits stay", async () => {
	const picked = { creditsSpentCents: 50_000_000, xpOut: 1000 };
	const kept = await addServer(picked);
	const mixed = await addServer({
		creditsSpentCents: OLD_SPEND_LIMIT_CENTS,
		xpOut: 1000,
	});
	expect(await clearOldSpendLimitOnce()).toEqual([String(mixed)]);
	expect(await budgetsOf(kept)).toEqual(picked);
	expect(await budgetsOf(mixed)).toEqual({ xpOut: 1000 });
});

test("it runs once: the same amount picked by staff later stays", async () => {
	expect(await clearOldSpendLimitOnce()).toEqual([]);
	const later = await addServer({ creditsSpentCents: OLD_SPEND_LIMIT_CENTS });
	expect(await clearOldSpendLimitOnce()).toBeNull();
	resetOldSpendLimitMemo();
	expect(await clearOldSpendLimitOnce()).toBeNull();
	expect(await budgetsOf(later)).toEqual({
		creditsSpentCents: OLD_SPEND_LIMIT_CENTS,
	});
});
