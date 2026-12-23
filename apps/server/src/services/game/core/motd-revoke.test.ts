// MOTD sign-in links after a game server loses its standing (#481): its key
// is revoked, it is suspended or disabled, here or in another API process.
// A link already handed out must stop at once, and the server must not get
// new links for longer than the 5 s token cache. Measured times are printed
// as `MOTD-REVOKE` lines.
import {
	afterEach,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";

import {
	GameMotdTokenModel,
	GameServerModel,
	mongoose,
	SessionModel,
} from "@hype/db";

import type { App } from "../../../app";
import { memoryRateLimits } from "../../../lib/rate-limit";
import { setGameTokenCache } from "../../../routes/game/auth";
import {
	forgetServerTokens,
	rotateServerToken,
	SERVER_TOKEN_CACHE_MS,
} from "../../servers/tokens";
import { clearGameDb, setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";
import { suspendServer } from "./budgets";
import { A } from "./protocol.fixtures";

let app: App;

beforeAll(async () => {
	app = await setupGameTests();
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
	memoryRateLimits.clear();
	// As in production: game reads may answer from the 5 s token cache.
	setGameTokenCache(true);
});

afterEach(() => {
	setGameTokenCache(false);
});

const report = (line: string) => console.log(`MOTD-REVOKE ${line}`);
const since = (t0: number) => Math.round(performance.now() - t0);

/** A present player on an official server, with one link minted (and the token cached). */
async function serverWithLink(): Promise<{ path: string; sim: SimServer }> {
	const sim = await createSimServer(app);
	sim.connect(A);
	await sim.flush();
	const res = await sim.request("GET", `/players/${A}/motd-link`);
	expect(res.status).toBe(200);
	const { url } = (await res.json()) as { url: string };
	return { path: new URL(url).pathname, sim };
}

/** A new mint with the server's old key: 200 or 429 (cooldown) means the key still works. */
const mintStatus = async (sim: SimServer) =>
	(await sim.request("GET", `/players/${A}/motd-link`)).status;

const keyRefused = (status: number) => status === 401 || status === 403;

/** Poll new mints until the key is refused; ms from `t0` (or -1 after 10 s). */
async function msUntilRefused(sim: SimServer, t0: number): Promise<number> {
	while (since(t0) < 10_000) {
		// biome-ignore lint/performance/noAwaitInLoops: polling one server in order
		if (keyRefused(await mintStatus(sim))) {
			return since(t0);
		}
		await new Promise((r) => setTimeout(r, 100));
	}
	return -1;
}

/** Land an already minted link: whether it signed anybody in. */
async function landSignsIn(path: string): Promise<boolean> {
	const res = await app.request(path);
	expect(res.status).toBe(302);
	const signedIn = res.headers.get("set-cookie") !== null;
	if (!signedIn) {
		expect(res.headers.get("location")).toContain("error=motd_expired");
	}
	return signedIn;
}

const motdSessions = () =>
	SessionModel.collection.countDocuments({ scope: "game-motd" });

const ACTIONS: {
	act: (sim: SimServer) => Promise<unknown>;
	name: string;
	sameProcess: boolean;
}[] = [
	{
		// POST /api/servers/admin/registry/:id/token { revoke: true }
		act: (sim) => rotateServerToken(sim.serverId, 0),
		name: "key revoked by an admin",
		sameProcess: true,
	},
	{
		act: (sim) =>
			suspendServer(new mongoose.Types.ObjectId(sim.serverId), "motd test"),
		name: "server suspended",
		sameProcess: true,
	},
	{
		// PATCH /api/servers/admin/registry/:id { enabled: false }
		act: async (sim) => {
			await GameServerModel.updateOne(
				{ _id: sim.serverId },
				{ $set: { enabled: false } }
			);
			forgetServerTokens(sim.serverId);
		},
		name: "server disabled by an admin",
		sameProcess: true,
	},
	{
		act: (sim) =>
			GameServerModel.updateOne(
				{ _id: sim.serverId },
				{
					$set: { apiKeyHash: "0".repeat(64) },
					$unset: { previousApiKeyHash: 1, previousKeyExpiresAt: 1 },
				}
			),
		name: "key revoked in another API process",
		sameProcess: false,
	},
	{
		act: (sim) =>
			GameServerModel.updateOne(
				{ _id: sim.serverId },
				{ $set: { suspendReason: "motd test", suspendedAt: new Date() } }
			),
		name: "server suspended in another API process",
		sameProcess: false,
	},
];

describe("MOTD links after a server loses its standing", () => {
	for (const { act, name, sameProcess } of ACTIONS) {
		test(`${name}: open links stop at once, new links stop in time`, async () => {
			const { path, sim } = await serverWithLink();
			const t0 = performance.now();
			await act(sim);
			const signedIn = await landSignsIn(path);
			const landMs = since(t0);
			const refusedMs = await msUntilRefused(sim, t0);
			report(
				`${name}: open link ${signedIn ? "STILL SIGNS IN" : "refused"} at ${landMs} ms; new links refused after ${refusedMs} ms`
			);
			expect(signedIn).toBe(false);
			expect(await motdSessions()).toBe(0);
			expect(refusedMs).toBeGreaterThanOrEqual(0);
			expect(refusedMs).toBeLessThanOrEqual(
				sameProcess ? 1000 : SERVER_TOKEN_CACHE_MS + 1000
			);
		}, 30_000);
	}

	test("a link minted from another process's stale cache never signs in", async () => {
		const { path, sim } = await serverWithLink();
		await GameServerModel.updateOne(
			{ _id: sim.serverId },
			{
				$set: { apiKeyHash: "0".repeat(64) },
				$unset: { previousApiKeyHash: 1, previousKeyExpiresAt: 1 },
			}
		);
		expect(await landSignsIn(path)).toBe(false);
		// The 30 s cooldown would hide the cached answer: clear it.
		await GameMotdTokenModel.deleteMany({});
		const res = await sim.request("GET", `/players/${A}/motd-link`);
		expect(res.status).toBe(200);
		const { url } = (await res.json()) as { url: string };
		expect(await landSignsIn(new URL(url).pathname)).toBe(false);
		expect(await motdSessions()).toBe(0);
	});

	test("a plain rotation keeps open links during its grace", async () => {
		const { path, sim } = await serverWithLink();
		await rotateServerToken(sim.serverId);
		expect(await landSignsIn(path)).toBe(true);
	});
});
