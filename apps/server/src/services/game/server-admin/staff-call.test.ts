// POST /server/staff-call (`!calladmin`, #1875): what staff read, that the call
// is kept as a player report, the wait of the caller, one alert per player, and
// an honest answer when Discord did not take it. Nothing reaches Discord: the
// feed is off in the tests, or answers from a stub.
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import {
	DiscordFeedPostModel,
	mongoose,
	PlayerReportModel,
	SupportReportModel,
} from "@hype/db";
import {
	STAFF_CALL_WAIT_SECONDS,
	type StaffCallBody,
	StaffCallResponse,
} from "@hype/game-contract";

import type { App } from "../../../app";
import { setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";
import { callStaff, staffCallMessage } from "./staff-call";
import {
	ADMIN,
	MOD,
	OTHER,
	PLAYER,
	resetServerAdmin,
	SERVER_ADMIN_MODELS,
	staffed,
	userIdOf,
} from "./testing";

let app: App;

beforeAll(async () => {
	app = await setupGameTests([
		...SERVER_ADMIN_MODELS,
		"DiscordFeedPost",
		"PlayerReport",
		"RateLimit",
		"SupportCounter",
		"SupportReport",
	]);
}, 120_000);

beforeEach(async () => {
	await resetServerAdmin();
});

/** PLAYER calls staff for OTHER. */
const call = (extra: Partial<StaffCallBody> = {}): StaffCallBody => ({
	callerName: "Victim",
	callerSteamId: PLAYER,
	map: "pl_upward",
	reason: "Cheating",
	targetName: "Aimbot *Andy*",
	targetSteamId: OTHER,
	...extra,
});

/** A server with MOD, PLAYER and OTHER in game. */
async function withPlayers(): Promise<SimServer> {
	const sim = await staffed(app);
	sim.connect(OTHER, "Aimbot *Andy*");
	await sim.flush();
	return sim;
}

const serverOf = (sim: SimServer) => ({
	_id: new mongoose.Types.ObjectId(sim.serverId),
	name: "Titan.TF | Upward",
});

/** Discord as a stub: every post is counted, `answer` says what it does. */
function discord(
	answer: () => Promise<Response> = () =>
		Promise.resolve(Response.json({ id: "42", type: 0 }))
) {
	const posts: Record<string, unknown>[] = [];
	return {
		deps: {
			fallback: null,
			fetchImpl: (url: string, init: RequestInit) => {
				if (init.method === "POST" && url.endsWith("/messages")) {
					posts.push(JSON.parse(String(init.body)));
				}
				return answer();
			},
			target: {
				channelId: "943456789012345678",
				kind: "bot" as const,
				token: "t",
			},
		},
		posts,
	};
}

interface Embed {
	author: { name: string };
	description: string;
	title: string;
	url: string;
}

describe("the message", () => {
	test("holds server, map, both players, the reason and a join link", () => {
		const message = staffCallMessage(
			{ _id: "6765a1b2c3d4e5f601234567", name: "Titan.TF | Upward" },
			call({ reason: "**aimbot** https://evil.example/x" }),
			12,
			new Date("2026-12-24T12:00:00Z")
		);
		const [embed] = message.embeds as Embed[];
		const text = embed?.description ?? "";
		expect(message.allowed_mentions).toEqual({ parse: [] });
		expect(embed?.author.name).toBe("Titan.TF | Upward");
		expect(embed?.title).toContain("#12");
		expect(embed?.url).toEndWith("/admin/reports/12");
		expect(text).toContain("pl\\_upward");
		expect(text).toContain("Aimbot \\*Andy\\*");
		expect(text).toContain(`/u/${OTHER}`);
		expect(text).toContain(`/u/${PLAYER}`);
		expect(text).toContain("/api/servers/6765a1b2c3d4e5f601234567/connect");
		// What a player wrote is text: no bold, no link of their own.
		expect(text).toContain("\\*\\*aimbot\\*\\*");
		expect(text).not.toContain("https://evil.example");
	});

	test("a player without a name shows as the SteamID", () => {
		const message = staffCallMessage(
			{ _id: "6765a1b2c3d4e5f601234567", name: "a" },
			call({ map: "", targetName: "" }),
			1,
			new Date()
		);
		const [embed] = message.embeds as Embed[];
		expect(embed?.description).toContain(`[${OTHER}](`);
		expect(embed?.description).toContain("**Map:** unknown");
	});
});

describe("a call", () => {
	test("is posted once and kept as a player report from the game", async () => {
		const sim = await withPlayers();
		const { deps, posts } = discord();
		const answer = await callStaff(serverOf(sim), call(), deps);
		expect(answer.result).toBe("sent");
		expect(answer.waitSeconds).toBeGreaterThan(0);
		expect(answer.waitSeconds).toBeLessThanOrEqual(STAFF_CALL_WAIT_SECONDS);
		expect(posts).toHaveLength(1);

		const report = await PlayerReportModel.findOne({
			number: answer.report,
		}).lean();
		expect(report?.category).toBe("Player Report");
		expect(report?.source).toBe("game");
		expect(report?.ref).toMatchObject({ id: OTHER, type: "player" });
		expect(String(report?.userId)).toBe(String(await userIdOf(PLAYER)));
		expect(report?.message).toContain("Cheating");
		expect(await SupportReportModel.countDocuments({ kind: "player" })).toBe(1);
	});

	test("the same caller waits, also for another player", async () => {
		const sim = await withPlayers();
		const { deps, posts } = discord();
		await callStaff(serverOf(sim), call(), deps);
		const again = await callStaff(
			serverOf(sim),
			call({ targetName: "Mod", targetSteamId: MOD }),
			deps
		);
		expect(again.result).toBe("wait");
		expect(again.report).toBeNull();
		expect(again.waitSeconds).toBeGreaterThan(0);
		expect(posts).toHaveLength(1);
		expect(await PlayerReportModel.countDocuments()).toBe(1);
	});

	test("a second player calling for the same one makes no second alert", async () => {
		const sim = await withPlayers();
		const { deps, posts } = discord();
		await callStaff(serverOf(sim), call(), deps);
		const byMod = { callerName: "Mod", callerSteamId: MOD };
		const second = await callStaff(serverOf(sim), call(byMod), deps);
		expect(second).toEqual({
			report: null,
			result: "duplicate",
			waitSeconds: 0,
		});
		expect(posts).toHaveLength(1);
		// It told nobody, so the second player may call for someone else now.
		const other = await callStaff(
			serverOf(sim),
			call({ ...byMod, targetName: "Victim", targetSteamId: PLAYER }),
			deps
		);
		expect(other.result).toBe("sent");
	});

	test("two at the same moment make one alert", async () => {
		const sim = await withPlayers();
		const { deps, posts } = discord();
		const results = await Promise.all([
			callStaff(serverOf(sim), call(), deps),
			callStaff(
				serverOf(sim),
				call({ callerName: "Mod", callerSteamId: MOD }),
				deps
			),
		]);
		expect(results.map((r) => r.result).sort()).toEqual(["duplicate", "sent"]);
		expect(posts).toHaveLength(1);
	});
});

describe("when Discord does not take it", () => {
	test("the answer says so, and a second try alerts under the same report", async () => {
		const sim = await withPlayers();
		const refused = discord(() =>
			Promise.resolve(new Response("{}", { status: 400 }))
		);
		const failed = await callStaff(serverOf(sim), call(), refused.deps);
		expect(failed.result).toBe("failed");
		expect(failed.waitSeconds).toBe(0);
		expect(failed.report).toBeGreaterThan(0);

		const { deps, posts } = discord();
		const retry = await callStaff(serverOf(sim), call(), {
			...deps,
			now: new Date(Date.now() + 1000),
		});
		expect(retry.result).toBe("sent");
		expect(retry.report).toBe(failed.report);
		expect(posts).toHaveLength(1);
		expect(await PlayerReportModel.countDocuments()).toBe(1);
	});

	test("rate limited by Discord: queued, not called sent", async () => {
		const sim = await withPlayers();
		const { deps } = discord(() =>
			Promise.resolve(Response.json({ retry_after: 2 }, { status: 429 }))
		);
		const answer = await callStaff(serverOf(sim), call(), deps);
		expect(answer.result).toBe("queued");
		expect(await DiscordFeedPostModel.countDocuments({ state: "queued" })).toBe(
			1
		);
	});

	test("a lost connection is not called sent, and is not posted twice", async () => {
		const sim = await withPlayers();
		const { deps } = discord(() => Promise.reject(new Error("reset")));
		const answer = await callStaff(serverOf(sim), call(), deps);
		expect(answer.result).toBe("failed");
		expect(answer.waitSeconds).toBeGreaterThan(0);
	});
});

describe("the route", () => {
	const PATH = "/server/staff-call";

	test("200 with an honest answer while the feed is off", async () => {
		const sim = await withPlayers();
		const res = await sim.request("POST", PATH, call());
		expect(res.status).toBe(200);
		const answer = StaffCallResponse.parse(await res.json());
		expect(answer.result).toBe("failed");
		expect(answer.report).toBeGreaterThan(0);
	});

	test("both players have to be on this server", async () => {
		const sim = await withPlayers();
		const caller = await sim.request(
			"POST",
			PATH,
			call({ callerSteamId: ADMIN })
		);
		expect(caller.status).toBe(403);
		const target = await sim.request(
			"POST",
			PATH,
			call({ targetSteamId: ADMIN })
		);
		expect(target.status).toBe(403);
		const elsewhere = await createSimServer(app);
		const other = await elsewhere.request("POST", PATH, call());
		expect(other.status).toBe(403);
		expect(await PlayerReportModel.countDocuments()).toBe(0);
	});

	test("a call for yourself or without a reason is refused", async () => {
		const sim = await withPlayers();
		for (const body of [
			call({ targetSteamId: PLAYER }),
			call({ reason: " a " }),
			{ ...call(), extra: 1 },
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: one request at a time
			const res = await sim.request("POST", PATH, body);
			expect(res.status).toBe(400);
		}
	});

	test("official servers only", async () => {
		const sim = await createSimServer(app, { trust: "community" });
		const res = await sim.request("POST", PATH, call());
		expect(res.status).toBe(403);
	});
});
