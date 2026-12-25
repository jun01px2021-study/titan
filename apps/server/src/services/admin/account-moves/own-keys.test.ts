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
/** A user id is stored as an ObjectId or as its string. */
const BY_USER = { $in: [subject.userId, String(subject.userId)] };

/** Collections with hundreds of thousands of rows or more on titan.tf. */
const LARGE = [
	"achievement_tiers",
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

const keysOf = (collection: string, who = subject) =>
	ownKeys(planOf(collection), who);

describe("the ids an account's rows are counted by", () => {
	test("items by user id, and by SteamID64 only where the user id is missing", () => {
		const keys = keysOf("store_inventory");
		expect(keys).toHaveLength(2);
		expect(keys).toContainEqual({ userId: BY_USER });
		expect(keys).toContainEqual({ steamId: STEAM, userId: null });
	});

	test("chat lines the other way round: there the SteamID64 has the index", () => {
		const keys = keysOf("chat_messages");
		expect(keys).toHaveLength(2);
		expect(keys).toContainEqual({ steamId: STEAM });
		expect(keys).toContainEqual({ steamId: null, userId: BY_USER });
	});

	test("the other id stays when it is the only one asked for", () => {
		expect(keysOf("chat_messages", { ...subject, steamId: null })).toEqual([
			{ userId: BY_USER },
		]);
	});

	test("after a move, also the locked account's rows with the new SteamID64", () => {
		const to = "76561198000000002";
		const chat = ownKeys(planOf("chat_messages"), subject, to);
		expect(chat).toHaveLength(2);
		expect(chat).toContainEqual({ steamId: STEAM });
		expect(chat).toContainEqual({
			steamId: { $in: [null, to] },
			userId: BY_USER,
		});
		// The player's own items hold the new SteamID64: they are not looked for.
		expect(ownKeys(planOf("store_inventory"), subject, to)).toEqual(
			keysOf("store_inventory")
		);
	});

	test("both stay as they are when many rows may lack the one with the index", () => {
		// A game event can have no SteamID64.
		const keys = keysOf("game_events");
		expect(keys).toHaveLength(2);
		expect(keys).toContainEqual({ steamId: STEAM });
		expect(keys).toContainEqual({ userId: BY_USER });
	});

	test.each(LARGE)("%s: every side of the or has an index", (collection) => {
		const { schema } = planOf(collection).model;
		const indexed = lookupKeys(schema);
		const keys = keysOf(collection);
		expect(keys.length).toBeGreaterThan(0);
		for (const key of keys) {
			expect(Object.keys(key).some((path) => indexed.has(path))).toBe(true);
		}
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
