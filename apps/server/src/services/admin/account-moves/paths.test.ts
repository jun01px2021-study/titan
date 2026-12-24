// Which fields a move to another Steam account (#246) rewrites, and the update
// it writes. No database: the registered schemas only.
import { describe, expect, test } from "bun:test";

import { mongoose } from "@hype/db";

import {
	KEPT_COLLECTIONS,
	pathKey,
	SWITCHED_COLLECTIONS,
	steamPaths,
	steamSegments,
	steamUpdate,
} from "./paths";

const OLD = "76561198000000001";
const NEW = "76561198000000002";
const { Schema } = mongoose;

const keyOf = (segments: { list: boolean; name: string }[]) =>
	segments.map((s) => (s.list ? `${s.name}[]` : s.name)).join(".");

describe("the SteamID64 fields of a schema", () => {
	const seat = new Schema({ steamId: String, team: String }, { _id: false });
	const schema = new Schema({
		botSteamId: String,
		noticeSteamIds: [String],
		players: [seat],
		steamId: String,
		title: String,
		winners: [String],
		winnerSteamId: String,
	});

	test("finds plain fields, lists and lists of subdocuments, not our bots", () => {
		expect(steamSegments(schema).map(keyOf).sort()).toEqual([
			"noticeSteamIds[]",
			"players[].steamId",
			"steamId",
			"winnerSteamId",
		]);
	});

	test("a list with another name counts in the collection it is known for", () => {
		const found = steamSegments(schema, "game_mission_runs").map(keyOf);
		expect(found).toContain("winners[]");
	});
});

describe("the update of a field", () => {
	const plain = { list: false, name: "steamId" };

	test("a plain field", () => {
		expect(
			steamUpdate({ path: "steamId", segments: [plain] }, OLD, NEW)
		).toEqual({
			arrayFilters: [],
			filter: { steamId: OLD },
			update: { $set: { steamId: NEW } },
		});
	});

	test("in a list only the entries of the player change", () => {
		const players = { list: true, name: "players" };
		expect(
			steamUpdate(
				{ path: "players.steamId", segments: [players, plain] },
				OLD,
				NEW
			)
		).toEqual({
			arrayFilters: [{ "h0.steamId": OLD }],
			filter: { "players.steamId": OLD },
			update: { $set: { "players.$[h0].steamId": NEW } },
		});
		const claims = { list: true, name: "claims" };
		expect(
			steamUpdate({ path: "claims", segments: [claims] }, OLD, NEW)
		).toEqual({
			arrayFilters: [{ h0: OLD }],
			filter: { claims: OLD },
			update: { $set: { "claims.$[h0]": NEW } },
		});
	});
});

describe("the fields of the real models", () => {
	const live = new Map(steamPaths().map((at) => [pathKey(at), at.live]));

	test("what players are looked up by changes with the switch", () => {
		expect(live.get("bans:steamId")).toBe(true);
		expect(live.get("game_player_states:steamId")).toBe(true);
		// Who took a supply drop: else the player could take it twice.
		expect(live.get("game_supply_rolls:claims")).toBe(true);
	});

	test("long histories are left to the sweep", () => {
		expect(live.get("chat_messages:steamId")).toBe(false);
		expect(live.get("game_events:steamId")).toBe(false);
	});

	test("kept and switched collections are not rewritten", () => {
		const names = new Set(steamPaths().map((at) => at.collection));
		const both = [...KEPT_COLLECTIONS, ...SWITCHED_COLLECTIONS];
		expect(both.filter((name) => names.has(name))).toEqual([]);
	});
});
