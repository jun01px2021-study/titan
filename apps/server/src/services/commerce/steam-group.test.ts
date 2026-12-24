// The Steam group check: what each answer of Steam means, how long it is kept,
// and that a failure never counts as an answer.
import {
	afterAll,
	beforeEach,
	describe,
	expect,
	setSystemTime,
	test,
} from "bun:test";

import { clearCache } from "../stats/cache";
import { createSteamWebApi } from "../tf2/steam/web-api";
import { STEAM_GROUP_GID } from "./constants";
import {
	isSteamGroupMember,
	MEMBER_CACHE_MS,
	OTHER_CACHE_MS,
	setSteamGroupReader,
	steamGroupState,
} from "./steam-group";

const PLAYER = "76561198300000001";
const OTHER_PLAYER = "76561198300000002";
const START = Date.parse("2026-01-01T12:00:00Z");

const groups = (...gids: string[]) => ({
	response: { groups: gids.map((gid) => ({ gid })), success: true },
});
const MEMBER = groups("1", STEAM_GROUP_GID);
const HIDDEN = { response: { success: false } };

let asked = 0;
let answer: () => Promise<unknown>;

beforeEach(() => {
	clearCache("steam-group:");
	setSystemTime(START);
	asked = 0;
	answer = () => Promise.resolve(MEMBER);
	setSteamGroupReader(() => {
		asked += 1;
		return answer();
	});
});

afterAll(() => {
	clearCache("steam-group:");
	setSteamGroupReader(null);
	setSystemTime();
});

describe("steamGroupState", () => {
	test("reads member, not a member and hidden groups", async () => {
		expect(await steamGroupState(PLAYER)).toBe("member");
		answer = () => Promise.resolve(groups("1"));
		expect(await steamGroupState(OTHER_PLAYER)).toBe("not-member");
		clearCache("steam-group:");
		answer = () => Promise.resolve(groups());
		expect(await steamGroupState(PLAYER)).toBe("not-member");
		answer = () => Promise.resolve(HIDDEN);
		expect(await steamGroupState(OTHER_PLAYER)).toBe("private");
	});

	test("a failure or an unreadable answer is unavailable, never thrown", async () => {
		answer = () => Promise.reject(new Error("down"));
		expect(await steamGroupState(PLAYER)).toBe("unavailable");
		answer = () => Promise.resolve({ nope: 1 });
		expect(await steamGroupState(OTHER_PLAYER)).toBe("unavailable");
	});

	test("an account without a SteamID never asks Steam", async () => {
		expect(await steamGroupState(null)).toBe("unavailable");
		expect(await steamGroupState("not-a-steamid")).toBe("unavailable");
		expect(asked).toBe(0);
	});

	test("a member is asked about once an hour", async () => {
		await Promise.all([1, 2, 3].map(() => steamGroupState(PLAYER)));
		setSystemTime(START + MEMBER_CACHE_MS - 1000);
		expect(await steamGroupState(PLAYER)).toBe("member");
		expect(asked).toBe(1);
		setSystemTime(START + MEMBER_CACHE_MS + 1000);
		await steamGroupState(PLAYER);
		expect(asked).toBe(2);
	});

	test("any other answer is kept a few seconds, then asked again", async () => {
		answer = () => Promise.resolve(groups("1"));
		await Promise.all([1, 2, 3].map(() => steamGroupState(PLAYER)));
		expect(await steamGroupState(PLAYER)).toBe("not-member");
		expect(asked).toBe(1);
		// The player joins and checks again.
		answer = () => Promise.resolve(MEMBER);
		setSystemTime(START + OTHER_CACHE_MS + 1);
		const again = await Promise.all(
			[1, 2, 3].map(() => steamGroupState(PLAYER))
		);
		expect(again).toEqual(["member", "member", "member"]);
		expect(asked).toBe(2);
	});

	test("a failure is kept a few seconds too", async () => {
		answer = () => Promise.reject(new Error("down"));
		await steamGroupState(PLAYER);
		await steamGroupState(PLAYER);
		expect(asked).toBe(1);
	});
});

describe("isSteamGroupMember (free trial)", () => {
	test("hidden groups are no; no answer is an error", async () => {
		expect(await isSteamGroupMember(PLAYER)).toBe(true);
		answer = () => Promise.resolve(HIDDEN);
		expect(await isSteamGroupMember(OTHER_PLAYER)).toBe(false);
		clearCache("steam-group:");
		answer = () => Promise.reject(new Error("down"));
		await expect(isSteamGroupMember(PLAYER)).rejects.toMatchObject({
			code: "STEAM_UNAVAILABLE",
			status: 503,
		});
	});
});

describe("Steam's HTTP answers", () => {
	const through = (body: string, status: number) => {
		const answered = () => Promise.resolve(new Response(body, { status }));
		const api = createSteamWebApi({
			fetch: answered as unknown as typeof fetch,
			key: () => "test-key",
		});
		setSteamGroupReader(api.playerGroups);
	};

	test("a 403 with an answer is a hidden profile", async () => {
		through(JSON.stringify(HIDDEN), 403);
		expect(await steamGroupState(PLAYER)).toBe("private");
	});

	test("a 403 page (refused key) and a 500 are unavailable", async () => {
		through("<html>Forbidden</html>", 403);
		expect(await steamGroupState(PLAYER)).toBe("unavailable");
		through("", 500);
		expect(await steamGroupState(OTHER_PLAYER)).toBe("unavailable");
	});
});
