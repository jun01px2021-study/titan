// Who is in the round, on the API's side (titantf/titan#1747): progress of a
// player who spent it outside the round is refused, whatever the server sends.
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import {
	GameQuestDefModel,
	GameQuestStateModel,
	GameServerModel,
	PlayerQuestModel,
	ProfileModel,
	QuestModel,
	ServerLiveModel,
} from "@hype/db";
import type { LawFilter } from "@hype/game-contract";

import type { App } from "../../../app";
import { seedLive } from "../../servers/live-state/testing";
import { countsOnOtherSide } from "../core/round-codes";
import { clearGameDb, setupGameTests } from "../testing/setup";
import { createSimServer } from "../testing/sim";
import { roundPlace } from "./round-side";

const RED = 2;
const BLU = 3;
const at = (map: string, tags: string[] = []) => roundPlace({ map, tags });

describe("which team plays the round", () => {
	test("RED, by the map when no tag names the mode", () => {
		for (const map of [
			"ff2_military",
			"vsh_skirmish",
			"vsh_dr_test",
			"dr_bank",
			"hidden_test",
			"mvm_decoy",
			"mvm_ma_lab",
		]) {
			expect(at(map)).toEqual({ other: "blue", slender: false });
		}
		expect(at("slender_claustrophobia")).toEqual({
			other: "blue",
			slender: true,
		});
	});

	test("RED on every map of an MvM server, BLU on a bowling map", () => {
		expect(at("pl_upward", ["mvm"])?.other).toBe("blue");
		expect(at("", ["mvm"])?.other).toBe("blue");
		expect(at("bowl_alley")?.other).toBe("red");
	});

	test("both teams elsewhere, also where one hunts the other", () => {
		for (const map of [
			"pl_upward",
			"koth_harvest_final",
			"ph_farm",
			"jb_x",
			"",
		]) {
			expect(at(map)).toBeNull();
		}
		expect(at("pl_upward", ["idle"])).toBeNull();
	});
});

describe("what counts from the other side", () => {
	const boss = { other: "blue", slender: false } as const;
	const waits = { other: "blue", slender: true } as const;

	test("a rule that names that team alone", () => {
		expect(countsOnOtherSide({ code: "win_round" }, boss)).toBe(false);
		expect(
			countsOnOtherSide({ code: "win_round", teams: ["blue"] }, boss)
		).toBe(true);
		expect(
			countsOnOtherSide({ code: "win_round", teams: ["blue", "red"] }, boss)
		).toBe(false);
	});

	test("time played as the boss, not while waiting in Slender Fortress", () => {
		expect(countsOnOtherSide({ code: "play_time" }, boss)).toBe(true);
		expect(countsOnOtherSide({ code: "play_time" }, waits)).toBe(false);
	});

	test("the end of a round, and what is no part of one", () => {
		for (const code of ["play_round", "top_damage_top3", "finish_job_lvl2"]) {
			expect(countsOnOtherSide({ code }, waits)).toBe(true);
		}
		expect(countsOnOtherSide({ code: "outlive" }, waits)).toBe(false);
	});
});

const PLAYER = "76561198000004747";
const MINUTE_MS = 60_000;
const TOP3: LawFilter = {
	gamemodes: { any: ["Slender Fortress"] },
	placement: { alive: 3, scope: "my" },
	self: { state: "alive" },
	v: 1,
};

let app: App;
let legacyId = 17_470;

beforeAll(async () => {
	app = await setupGameTests(["PlayerQuest", "Quest", "ServerLive"]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
});

/** Hold a daily contract at 0 of 1 on a Slender map and let the server send 1. */
async function sendOne(
	code: string,
	filter: LawFilter,
	team: number,
	teamSince: Date
) {
	const sim = await createSimServer(app);
	const server = await GameServerModel.findByIdAndUpdate(sim.serverId, {
		$set: { tags: [] },
	});
	sim.map = "slender_claustrophobia";
	sim.connect(PLAYER);
	await sim.flush();
	const profile = await ProfileModel.findOne({ steamId: PLAYER }).lean();
	await GameQuestStateModel.updateOne(
		{ userId: profile?.userId },
		{ $set: { lastDropAt: new Date(), steamId: PLAYER } },
		{ upsert: true }
	);
	legacyId += 1;
	const quest = await QuestModel.create({
		description: "Place Top 3 in Slender Fortress",
		enabled: true,
		filter,
		legacyId,
		points: 5,
		reward: 5,
	});
	await GameQuestDefModel.create({
		code,
		questId: quest._id,
		retired: false,
		type: "PvP",
	});
	const held = await PlayerQuestModel.create({
		progress: 0,
		questId: quest._id,
		receivedAt: new Date(Date.now() - MINUTE_MS),
		status: 0,
		steamId: PLAYER,
		userId: profile?.userId,
	});
	if (!server) {
		throw new Error("no server");
	}
	await seedLive(server._id, {
		map: sim.map,
		playerList: [
			{
				class: 1,
				name: "Player",
				score: 0,
				sessionTime: 0,
				steamId: PLAYER,
				team,
			},
		],
		players: 1,
	});
	await ServerLiveModel.updateOne(
		{ "playerList.steamId": PLAYER, serverId: server._id },
		{ $set: { "playerList.$.teamAt": teamSince } }
	);
	sim.counter(PLAYER, `quest:${held._id}`, 1);
	sim.flushCounters(PLAYER);
	await sim.flush();
	const after = await PlayerQuestModel.findById(held._id).lean();
	return after?.progress;
}

describe("a Slender Fortress contract", () => {
	const longAgo = new Date(Date.now() - 60 * MINUTE_MS);
	const later = new Date(Date.now() + 60 * MINUTE_MS);

	test("Top 3 is refused for who waited on BLU all the time", async () => {
		expect(await sendOne("outlive", TOP3, BLU, longAgo)).toBe(0);
	});

	test("Top 3 counts for a RED player", async () => {
		expect(await sendOne("outlive", TOP3, RED, longAgo)).toBe(1);
	});

	test("who was caught a moment ago keeps what they did on RED", async () => {
		expect(await sendOne("outlive", TOP3, BLU, later)).toBe(1);
	});

	test("playing the round counts for who is caught at its end", async () => {
		expect(await sendOne("play_round", { v: 1 }, BLU, longAgo)).toBe(1);
	});
});
