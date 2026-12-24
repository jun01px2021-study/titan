// The counts of a move (#246) must not read a whole collection: the live
// preview once ran out of time on 9 million items. No database: the registered
// schemas only.
import { describe, expect, test } from "bun:test";

import { mongoose } from "@hype/db";

import { accountPlans, type Subject } from "../../core/account-data/policy";
import { lookupKeys, ownKeys } from "./own-keys";

const STEAM = "76561198000000001";
const subject: Subject = {
	steamId: STEAM,
	userId: new mongoose.Types.ObjectId(),
};

/** Collections with hundreds of thousands of rows or more on titan.tf. */
const LARGE = [
	"chat_messages",
	"item_drops",
	"medal_grants",
	"quest_inventory",
	"server_connects",
	"server_disconnects",
	"server_playtimes",
	"store_inventory",
	"user_challenges",
];

function planOf(collection: string) {
	const plan = accountPlans().find((row) => row.collection === collection);
	if (!plan) {
		throw new Error(`No plan for ${collection}`);
	}
	return plan;
}

const pathsOf = (collection: string, who = subject) =>
	ownKeys(planOf(collection), who).flatMap((key) => Object.keys(key));

describe("the ids an account's rows are counted by", () => {
	test("items by user id, chat lines by SteamID64: the one with an index", () => {
		expect(pathsOf("store_inventory")).toEqual(["userId"]);
		expect(pathsOf("chat_messages")).toEqual(["steamId"]);
	});

	test("the other id stays when it is the only one asked for", () => {
		expect(pathsOf("chat_messages", { ...subject, steamId: null })).toEqual([
			"userId",
		]);
	});

	test("both stay when the one with the index may be missing on a row", () => {
		// A game event can have no SteamID64.
		expect(pathsOf("game_events").sort()).toEqual(["steamId", "userId"]);
	});

	test.each(LARGE)("%s: every id has an index", (collection) => {
		const { schema } = planOf(collection).model;
		const indexed = lookupKeys(schema);
		const paths = pathsOf(collection);
		expect(paths.length).toBeGreaterThan(0);
		expect(paths.filter((path) => !indexed.has(path))).toEqual([]);
	});

	test("no collection with rows of the account is left out", () => {
		for (const plan of accountPlans()) {
			const owned = plan.ownerIds.length + plan.ownerSteam.length > 0;
			// The account itself is found by its _id.
			if (owned && plan.collection !== "user") {
				expect([plan.collection, ownKeys(plan, subject).length > 0]).toEqual([
					plan.collection,
					true,
				]);
			}
		}
	});
});

describe("the index check", () => {
	test("reads leading keys and leaves partial indexes out", () => {
		const schema = new mongoose.Schema({ a: String, b: String, c: String });
		schema.index({ a: 1, b: 1 });
		schema.index({ c: 1 }, { partialFilterExpression: { b: "x" } });
		expect([...lookupKeys(schema)].sort()).toEqual(["_id", "a"]);
	});
});
