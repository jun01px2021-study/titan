// Active time by game mode and class (#779): which counter keys carry it, and
// that no flush stores more of it than the player was really active.
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";

import { GamePlaytimeDayModel } from "@hype/db";

import type { App } from "../../../app";
import { createSimServer, type SimServer } from "../testing/sim";
import { activeIncrements, activeOf } from "./active-time";
import { A, resetPlayersChat, setupPlayersChat } from "./testing";
import { utcDay } from "./util";

const entry = (key: string, delta = 10) => ({
	delta,
	parts: key.split(":").slice(1),
});

describe("the counter key", () => {
	test("names a known mode and class", () => {
		expect(activeOf(entry("playtime:active:mvm:scout"))).toEqual({
			className: "scout",
			mode: "mvm",
			seconds: 10,
		});
		expect(activeOf(entry("playtime:active:orange:spy"))?.mode).toBe("orange");
		expect(activeOf(entry("playtime:active:none:medic"))?.mode).toBe("none");
	});

	test("anything else is not active time", () => {
		for (const key of [
			"playtime:red",
			"playtime:active",
			"playtime:active:mvm",
			"playtime:active:mvm:saxton",
			"playtime:active:no-such-mode:scout",
			"playtime:active:mvm:scout:more",
			"playtime:active:$where:scout",
		]) {
			expect(activeOf(entry(key)), key).toBeNull();
		}
	});
});

describe("the fields added", () => {
	const scout = { className: "scout", mode: "mvm", seconds: 10 };

	test("a second counts for its mode and its class", () => {
		const spy = { className: "spy", mode: "mvm", seconds: 5 };
		expect(activeIncrements([scout, spy], 60)).toEqual({
			"classes.scout": 10,
			"classes.spy": 5,
			"modes.mvm": 15,
		});
	});

	test("without a mode it counts for the class only", () => {
		expect(activeIncrements([{ ...scout, mode: "none" }], 60)).toEqual({
			"classes.scout": 10,
		});
	});

	test("never more than the budget, over all keys together", () => {
		const other = { className: "spy", mode: "dodgeball", seconds: 10 };
		expect(activeIncrements([scout, other], 12)).toEqual({
			"classes.scout": 10,
			"classes.spy": 2,
			"modes.dodgeball": 2,
			"modes.mvm": 10,
		});
		expect(activeIncrements([scout], 0)).toEqual({});
	});
});

describe("a flush", () => {
	let app: App;

	beforeAll(async () => {
		app = await setupPlayersChat();
	}, 120_000);

	beforeEach(resetPlayersChat);

	async function connected(
		options: Parameters<typeof createSimServer>[1] = {}
	): Promise<SimServer> {
		const sim = await createSimServer(app, options);
		sim.connect(A, undefined, sim.now() - 15);
		await sim.flush();
		return sim;
	}

	const today = () =>
		GamePlaytimeDayModel.findOne({
			day: utcDay(new Date()),
			steamId: A,
		}).lean<{
			classes?: Record<string, number>;
			modes?: Record<string, number>;
			red?: number;
		}>();

	test("stores the seconds once, also when it is sent twice", async () => {
		const sim = await connected();
		sim.counter(A, "playtime:red", 10);
		sim.counter(A, "playtime:active:mvm:scout", 6);
		sim.counter(A, "playtime:active:mvm:medic", 4);
		sim.flushCounters(A);
		await sim.flush({ duplicate: true });
		expect(await today()).toMatchObject({
			classes: { medic: 4, scout: 6 },
			modes: { mvm: 10 },
			red: 10,
		});
	});

	test("AFK seconds are left out, whatever the server claims", async () => {
		const sim = await connected();
		sim.counter(A, "playtime:red", 10);
		sim.counter(A, "playtime:afk", 7);
		sim.counter(A, "playtime:active:mvm:scout", 10);
		sim.flushCounters(A);
		await sim.flush();
		expect(await today()).toMatchObject({
			classes: { scout: 3 },
			modes: { mvm: 3 },
		});
	});

	test("active time without play is not stored", async () => {
		const sim = await connected();
		sim.counter(A, "playtime:spectator", 10);
		sim.counter(A, "playtime:active:mvm:scout", 10);
		sim.flushCounters(A);
		await sim.flush();
		const row = await today();
		expect(row?.classes?.scout).toBeUndefined();
		expect(row?.modes?.mvm).toBeUndefined();
	});
});
