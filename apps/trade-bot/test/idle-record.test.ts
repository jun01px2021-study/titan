// The idle server's address follows its live record on the site (#1332).
import { describe, expect, test } from "bun:test";

import { IdleRecord, idleServerAddress } from "../src/idle-record";
import type { GamePlayed } from "../src/playing";
import { captureLogger } from "./fixtures";

const ID = "6b0000000000000000000001";
const list = (connectUrl: unknown, serverId = ID) => ({
	servers: [
		{ connectUrl: "steam://connect/10.0.0.9:27015", serverId: "other" },
		{ connectUrl, serverId },
	],
});

function makeRecord() {
	const moves: (GamePlayed | null)[] = [];
	const urls: string[] = [];
	let answer: () => Response = () => Response.json({});
	const record = new IdleRecord({
		appId: 440,
		backendUrl: "https://hype.example.com/base",
		fetch: (url) => {
			urls.push(url);
			try {
				return Promise.resolve(answer());
			} catch (error) {
				return Promise.reject(error);
			}
		},
		log: captureLogger().logger,
		playing: { moveTo: (game) => moves.push(game) },
		serverId: ID,
	});
	return {
		moves,
		read: (next: () => Response) => {
			answer = next;
			return record.read();
		},
		urls,
	};
}

describe("idle server record", () => {
	test("the address comes from the record with the id", () => {
		expect(idleServerAddress(list("steam://connect/10.0.0.1:27015"), ID)).toBe(
			"10.0.0.1:27015"
		);
		expect(idleServerAddress(list("x", "someone-else"), ID)).toBeNull();
	});

	test("an answer that is no server list says nothing", () => {
		for (const body of [null, {}, { servers: [] }, { servers: "x" }]) {
			expect(idleServerAddress(body, ID)).toBeUndefined();
		}
		expect(idleServerAddress(list("https://example.com"), ID)).toBeUndefined();
		expect(idleServerAddress(list(undefined), ID)).toBeUndefined();
	});

	test("moves once per change, and off when the server is gone", async () => {
		const { moves, read, urls } = makeRecord();
		const at = (ip: string) => () =>
			Response.json(list(`steam://connect/${ip}:27015`));
		await read(at("10.0.0.1"));
		await read(at("10.0.0.1"));
		expect(urls[0]).toBe("https://hype.example.com/api/servers");
		expect(moves).toEqual([
			{ game_id: 440, game_ip_address: 167_772_161, game_port: 27_015 },
		]);
		await read(at("10.0.0.2"));
		expect(moves.at(-1)).toEqual({
			game_id: 440,
			game_ip_address: 167_772_162,
			game_port: 27_015,
		});
		await read(() => Response.json(list("x", "someone-else")));
		expect(moves.at(-1)).toBeNull();
		expect(moves).toHaveLength(3);
	});

	test("a site that does not answer changes nothing", async () => {
		const { moves, read } = makeRecord();
		await read(() => new Response("down", { status: 502 }));
		await read(() => new Response("<html>"));
		await read(() => {
			throw new Error("offline");
		});
		expect(moves).toEqual([]);
	});
});
