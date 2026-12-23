// The Steam status: TF2 between jobs, never against another session, and the
// idle server (#1332).
import { describe, expect, test } from "bun:test";

import SteamUser from "steam-user";

import { sleep } from "../src/backoff";
import { BOT, type FakeClient, makeBot } from "./fake-steam-bot";

describe("SteamBot shows as playing TF2", () => {
	const logOn = (client: FakeClient) => {
		client.steamID = { getSteamID64: () => BOT };
		client.emit("loggedOn");
	};

	test("every logon goes online and plays app 440 once Steam says nobody else plays", () => {
		const { bot, client } = makeBot();
		bot.start();
		logOn(client);
		expect(client.personas).toEqual([SteamUser.EPersonaState.Online]);
		expect(client.games).toEqual([]); // asks first
		client.emit("playingState", false, 0);
		expect(client.games).toEqual([[440]]);
		client.emit("disconnected", 0, "Steam update");
		logOn(client);
		client.emit("playingState", false, 0);
		expect(client.games).toEqual([[440], [440]]);
		bot.shutdown();
	});

	test("the desktop client playing at logon: no game sent at all, take over when it stops", () => {
		const { bot, client } = makeBot();
		bot.start();
		logOn(client);
		client.emit("playingState", true, 440); // the Mac plays TF2
		expect(client.games).toEqual([]); // sending one would get the bot kicked
		client.emit("playingState", false, 0); // it closed the game
		expect(client.games).toEqual([[440]]);
		// our own game change echoes back: no loop
		client.emit("playingState", false, 440);
		expect(client.games).toHaveLength(1);
		bot.shutdown();
	});

	test("another session starting later blocks it: no kick, take over when it stops", () => {
		const { bot, client } = makeBot();
		bot.start();
		logOn(client);
		client.emit("playingState", false, 0);
		client.emit("playingState", true, 440);
		expect(client.games).toHaveLength(1);
		client.emit("playingState", false, 0);
		expect(client.games).toEqual([[440], [440]]);
		bot.shutdown();
	});

	test("a logon while blocked asks again (Steam resends the state)", () => {
		const { bot, client } = makeBot();
		bot.start();
		logOn(client);
		client.emit("playingState", true, 440);
		logOn(client);
		expect(client.games).toEqual([]);
		client.emit("playingState", false, 0);
		expect(client.games).toEqual([[440]]);
		bot.shutdown();
	});

	test("no playingState after logon: plays after the grace period", async () => {
		const { bot, client } = makeBot({}, "refresh-token-value", 20);
		bot.start();
		logOn(client);
		expect(client.games).toEqual([]);
		await sleep(60);
		expect(client.games).toEqual([[440]]);
		bot.shutdown();
	});

	test("PLAYING_APP_ID=0 shows no game", () => {
		const { bot, client } = makeBot({ PLAYING_APP_ID: "0" });
		bot.start();
		logOn(client);
		client.emit("playingState", false, 0);
		expect(client.games).toEqual([]);
		expect(client.personas).toEqual([SteamUser.EPersonaState.Online]);
		bot.shutdown();
	});

	test("IDLE_SERVER: plays TF2 on that server, off for work, back after", () => {
		const { bot, client } = makeBot({ IDLE_SERVER: "10.0.0.1:27015" });
		bot.start();
		logOn(client);
		client.emit("playingState", false, 0);
		const seat = {
			game_id: 440,
			game_ip_address: 167_772_161,
			game_port: 27_015,
		};
		expect(client.games).toEqual([[seat]]);
		bot.playing.setAway(true, "offer");
		client.emit("playingState", false, 0); // the echo does not bring it back
		expect(client.games).toEqual([[seat], []]);
		bot.playing.setAway(false, "idle");
		expect(client.games).toEqual([[seat], [], [seat]]);
		bot.shutdown();
	});

	test("IDLE_SERVER_ID: no game until the address is read, then it follows it", () => {
		const { bot, client } = makeBot({
			IDLE_SERVER_ID: "6b0000000000000000000001",
		});
		const at = (ip: number) => ({
			game_id: 440,
			game_ip_address: ip,
			game_port: 27_015,
		});
		bot.start();
		logOn(client);
		client.emit("playingState", false, 0);
		expect(client.games).toEqual([]);
		bot.playing.moveTo(at(1));
		expect(client.games).toEqual([[at(1)]]);
		bot.playing.setAway(true, "offer");
		bot.playing.moveTo(at(2)); // the bot works: the new address waits
		expect(client.games).toEqual([[at(1)], []]);
		bot.playing.setAway(false, "idle");
		bot.playing.moveTo(null);
		expect(client.games).toEqual([[at(1)], [], [at(2)], []]);
		bot.shutdown();
	});

	test("PLAYING_YIELD_MS: no game for that long after another session or a kick", () => {
		const { bot, client } = makeBot({ PLAYING_YIELD_MS: "600000" });
		bot.start();
		logOn(client);
		client.emit("playingState", true, 440);
		client.emit("playingState", false, 0); // a proof client restarting TF2
		client.emit(
			"error",
			Object.assign(new Error("LoggedInElsewhere"), { eresult: 6 })
		);
		logOn(client);
		client.emit("playingState", false, 0);
		expect(client.games).toEqual([]);
		bot.shutdown();
	});

	test("nothing is sent once stopped, not even by a pending grace timer", async () => {
		const { bot, client } = makeBot({}, "refresh-token-value", 20);
		bot.start();
		logOn(client);
		bot.shutdown();
		client.emit("playingState", false, 0);
		await sleep(60);
		expect(client.games).toEqual([]);
	});
});
