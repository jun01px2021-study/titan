// The bot itself: heartbeat, the single-instance lease, and its sign-in
// (token, HMAC, replay).
import { describe, expect, test } from "bun:test";
import { randomBytes } from "node:crypto";
import { TradeBotHeartbeatModel } from "@hype/db";
import { Hono } from "hono";

import { botAuth, mongoNonceStore, type NonceStore } from "./auth";
import { recordHeartbeat, releaseLease } from "./bot-status";
import {
	botApiSecrets,
	publicConfig,
	type TradebotConfig,
	tradebotConfigFromEnv,
} from "./config";
import { createOrder } from "./orders";
import {
	canonicalRequest,
	sha256Hex,
	signCanonical,
	tokenMatches,
} from "./signing";
import {
	config,
	HMAC,
	makeUser,
	registerTradebotSuite,
	TOKEN,
} from "./tradebot.fixtures";

registerTradebotSuite();

/* --------------------------- review regressions --------------------------- */

const instance = () => randomBytes(16).toString("hex");

describe("bot heartbeat and lease (alerting, single instance)", () => {
	test("orders need a live, unpaused bot; one instance holds the lease", async () => {
		await TradeBotHeartbeatModel.deleteMany({});
		const live = { ...config, heartbeatMaxAgeMs: 5 * 60_000 };
		const user = await makeUser();
		await expect(
			createOrder(user.userId, { months: 1 }, live)
		).rejects.toMatchObject({ code: "BOT_OFFLINE", status: 503 });

		const a = instance();
		const b = instance();
		await recordHeartbeat({ healthy: true, instanceId: a, paused: true });
		await expect(
			createOrder(user.userId, { months: 1 }, live)
		).rejects.toMatchObject({ code: "BOT_OFFLINE" });
		await recordHeartbeat({
			healthy: true,
			instanceId: a,
			inventoryKeys: 3,
			paused: false,
		});
		expect((await createOrder(user.userId, { months: 1 }, live)).created).toBe(
			true
		);

		await expect(
			recordHeartbeat({ healthy: true, instanceId: b, paused: false })
		).rejects.toMatchObject({ code: "LEASE_HELD", status: 409 });
		await releaseLease(a);
		await recordHeartbeat({ healthy: true, instanceId: b, paused: false });
		await expect(
			recordHeartbeat({ healthy: true, instanceId: a, paused: false })
		).rejects.toMatchObject({ code: "LEASE_HELD" });
		await releaseLease(b);
	});
});

/* --------------------------------- bot auth -------------------------------- */

function signedRequest(
	method: string,
	path: string,
	body: string,
	opts: {
		hmac?: string;
		nonce?: string;
		timestamp?: number;
		token?: string;
	} = {}
): Request {
	const timestamp = String(opts.timestamp ?? Date.now());
	const nonce = opts.nonce ?? randomBytes(16).toString("hex");
	const signature = signCanonical(
		opts.hmac ?? HMAC,
		canonicalRequest({ body, method, nonce, path, timestamp })
	);
	return new Request(`http://localhost${path}`, {
		body: method === "GET" ? undefined : body,
		headers: {
			authorization: `Bearer ${opts.token ?? TOKEN}`,
			"content-type": "application/json",
			"x-bot-nonce": nonce,
			"x-bot-signature": signature,
			"x-bot-timestamp": timestamp,
		},
		method,
	});
}

function authApp(nonces: NonceStore, cfg: TradebotConfig = config) {
	const app = new Hono();
	app.use("/bot/*", botAuth({ nonces, secrets: () => botApiSecrets(cfg) }));
	app.post("/bot/echo", async (c) => c.json(await c.req.json()));
	app.get("/bot/ping", (c) => c.json({ ok: true }));
	return app;
}

const memoryNonces = (): NonceStore => {
	const seen = new Set<string>();
	return {
		consume(nonce) {
			if (seen.has(nonce)) {
				return Promise.resolve(false);
			}
			seen.add(nonce);
			return Promise.resolve(true);
		},
	};
};

const codeOf = async (res: Response) =>
	((await res.json()) as { error?: { code: string } }).error?.code;

describe("bot auth", () => {
	test("shared signing test vector (mirrored in apps/trade-bot)", () => {
		const canonical = canonicalRequest({
			body: '{"a":1}',
			method: "post",
			nonce: "00112233445566778899aabbccddeeff",
			path: "/api/tradebot/bot/fulfil",
			timestamp: "1700000000000",
		});
		expect(canonical).toBe(
			`1700000000000\n00112233445566778899aabbccddeeff\nPOST\n/api/tradebot/bot/fulfil\n${sha256Hex('{"a":1}')}`
		);
		expect(signCanonical("test-secret", canonical)).toBe(
			"543ddb6d356f55123c9db253fd4a1131a133aa94148a56c6123f84e691fe3360"
		);
		expect(tokenMatches(TOKEN, sha256Hex(TOKEN))).toBe(true);
		expect(tokenMatches(`${TOKEN}x`, sha256Hex(TOKEN))).toBe(false);
	});

	test("valid signed GET and POST pass; body is still readable", async () => {
		const app = authApp(memoryNonces());
		const get = await app.request(signedRequest("GET", "/bot/ping?x=1", ""));
		expect(get.status).toBe(200);
		const post = await app.request(
			signedRequest("POST", "/bot/echo", '{"hello":"world"}')
		);
		expect(post.status).toBe(200);
		expect(await post.json()).toEqual({ hello: "world" });
	});

	test("missing or wrong bearer token → 401", async () => {
		const app = authApp(memoryNonces());
		const wrong = await app.request(
			signedRequest("GET", "/bot/ping", "", { token: "nope-nope-nope" })
		);
		expect(wrong.status).toBe(401);
		expect(await codeOf(wrong)).toBe("BOT_UNAUTHORIZED");
		const none = await app.request(
			new Request("http://localhost/bot/ping", { method: "GET" })
		);
		expect(none.status).toBe(401);
	});

	test("wrong HMAC key, tampered body or tampered path → 401", async () => {
		const app = authApp(memoryNonces());
		const badKey = await app.request(
			signedRequest("GET", "/bot/ping", "", {
				hmac: "another-secret-another-secret-xx",
			})
		);
		expect(await codeOf(badKey)).toBe("BOT_BAD_SIGNATURE");

		const req = signedRequest("POST", "/bot/echo", '{"keys":["1"]}');
		const tampered = new Request(req.url, {
			body: '{"keys":["1","2"]}',
			headers: req.headers,
			method: "POST",
		});
		const res = await app.request(tampered);
		expect(res.status).toBe(401);
		expect(await codeOf(res)).toBe("BOT_BAD_SIGNATURE");

		const signedForPing = signedRequest("GET", "/bot/ping", "");
		const moved = new Request("http://localhost/bot/ping?admin=1", {
			headers: signedForPing.headers,
		});
		expect(await codeOf(await app.request(moved))).toBe("BOT_BAD_SIGNATURE");
	});

	test("timestamp skew > 5 minutes → 401", async () => {
		const app = authApp(memoryNonces());
		for (const skew of [-6 * 60_000, 6 * 60_000]) {
			// biome-ignore lint/performance/noAwaitInLoops: sequential cases
			const res = await app.request(
				signedRequest("GET", "/bot/ping", "", { timestamp: Date.now() + skew })
			);
			expect(res.status).toBe(401);
			expect(await codeOf(res)).toBe("BOT_STALE_REQUEST");
		}
	});

	test("replayed nonce → 401 (Mongo nonce store)", async () => {
		const app = authApp(mongoNonceStore);
		const nonce = randomBytes(16).toString("hex");
		const timestamp = Date.now();
		const first = await app.request(
			signedRequest("POST", "/bot/echo", "{}", { nonce, timestamp })
		);
		expect(first.status).toBe(200);
		const replay = await app.request(
			signedRequest("POST", "/bot/echo", "{}", { nonce, timestamp })
		);
		expect(replay.status).toBe(401);
		expect(await codeOf(replay)).toBe("BOT_REPLAYED");
	});

	test("bot API disabled without secrets → 503", async () => {
		const app = authApp(memoryNonces(), {
			...config,
			hmacSecrets: [],
			tokenSha256s: [],
		});
		const res = await app.request(signedRequest("GET", "/bot/ping", ""));
		expect(res.status).toBe(503);
	});

	test("TRADEBOT_ENABLED=false is a kill switch: valid credentials get 503", async () => {
		const off = tradebotConfigFromEnv({
			TRADEBOT_API_TOKEN_SHA256: sha256Hex(TOKEN),
			TRADEBOT_BOT_STEAMID: config.botSteamId,
			TRADEBOT_ENABLED: false,
			TRADEBOT_HMAC_SECRET: HMAC,
			TRADEBOT_TRADE_URL: config.tradeUrl,
		});
		expect(off.configured).toBe(true);
		const app = authApp(memoryNonces(), off);
		const res = await app.request(signedRequest("GET", "/bot/ping", ""));
		expect(res.status).toBe(503);
		expect(await codeOf(res)).toBe("BOT_API_DISABLED");
		expect(publicConfig(off).mode).toBe("paused");
		expect(publicConfig({ ...off, configured: false }).mode).toBe("manual");
	});

	test("secret rotation: old and new token/HMAC pairs both pass", async () => {
		const NEW_TOKEN = "new-bot-token-for-tests-0123456789abcd";
		const NEW_HMAC = "new-hmac-secret-for-tests-0123456789abcdef";
		const rotating = tradebotConfigFromEnv({
			TRADEBOT_API_TOKEN_SHA256: `${sha256Hex(NEW_TOKEN)},${sha256Hex(TOKEN)}`,
			TRADEBOT_BOT_STEAMID: config.botSteamId,
			TRADEBOT_ENABLED: true,
			TRADEBOT_HMAC_SECRET: `${NEW_HMAC},${HMAC}`,
			TRADEBOT_TRADE_URL: config.tradeUrl,
		});
		const app = authApp(memoryNonces(), rotating);
		const oldPair = await app.request(signedRequest("GET", "/bot/ping", ""));
		const newPair = await app.request(
			signedRequest("GET", "/bot/ping", "", {
				hmac: NEW_HMAC,
				token: NEW_TOKEN,
			})
		);
		expect([oldPair.status, newPair.status]).toEqual([200, 200]);
	});
});
