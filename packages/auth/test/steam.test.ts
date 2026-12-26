// Steam OpenID sign-in, the only login method: forged assertions, state
// binding/replay, callbackURL trust, and user/account/profile creation. Then
// the linked-account cases (Discord and GitHub, linked-accounts.cases.ts).
// Drives `auth.handler` against a throwaway database with Steam and GitHub
// stubbed (harness.ts).
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";

import { mongoose, ProfileModel } from "@hype/db";
import { testDatabaseUrl } from "@hype/db/testing";

import { STEAM_OPENID_ENDPOINT } from "../src/plugins/steam";
import {
	AUTH,
	auth,
	BASE,
	begin,
	callback,
	errorOf,
	OTHER_STEAM_ID,
	otherPair,
	rawCallback,
	realFetch,
	STEAM_ID,
	steam,
} from "./harness";
import { linkedAccountCases } from "./linked-accounts.cases";

beforeAll(async () => {
	// The harness opened this process's own throwaway database: never drop
	// anything else.
	const own = new URL(testDatabaseUrl("auth")).pathname.slice(1);
	expect(mongoose.connection.name).toBe(own);
	await mongoose.connection.dropDatabase();
	await ProfileModel.createIndexes();
}, 60_000);

afterAll(async () => {
	globalThis.fetch = realFetch;
	await mongoose.connection.dropDatabase();
	await mongoose.disconnect();
});

beforeEach(() => {
	steam.verdict = "is_valid:true";
	steam.calls = 0;
});

describe("steam sign-in", () => {
	test("rejects a forged claimed_id", async () => {
		const s = await begin();
		const other = "https://evil.example/openid/id/76561198000000043";
		const res = await callback(s, {
			"openid.claimed_id": other,
			"openid.identity": other,
		});
		expect(res.status).toBe(302);
		expect(errorOf(res)).toBe("steam_verification_failed");
		expect(steam.calls).toBe(0);
	});

	test("rejects a forged op_endpoint", async () => {
		const s = await begin();
		const res = await callback(s, {
			"openid.op_endpoint": "https://evil.example/openid/login",
		});
		expect(errorOf(res)).toBe("steam_verification_failed");
	});

	test("rejects a return_to that does not match the state", async () => {
		const s = await begin();
		const res = await callback(s, {
			"openid.return_to": `${AUTH}/steam/callback?state=${"x".repeat(32)}`,
		});
		expect(errorOf(res)).toBe("steam_verification_failed");
	});

	test("rejects a missing signed field", async () => {
		const s = await begin();
		const res = await callback(s, {
			"openid.signed": "signed,op_endpoint,claimed_id,identity",
		});
		expect(errorOf(res)).toBe("steam_verification_failed");
	});

	test("rejects when Steam answers is_valid:false", async () => {
		steam.verdict = "is_valid:false";
		const s = await begin();
		const res = await callback(s);
		expect(errorOf(res)).toBe("steam_verification_failed");
		expect(steam.calls).toBe(1);
	});

	test("rejects a callback without the state cookie", async () => {
		const s = await begin();
		const res = await callback(s, {}, "");
		expect(errorOf(res)).toBe("steam_state_mismatch");
	});

	test("rejects a state cookie from another sign-in", async () => {
		const a = await begin();
		const b = await begin();
		const res = await callback(a, {}, b.cookie);
		expect(errorOf(res)).toBe("steam_state_mismatch");
	});

	test("rejects an untrusted callbackURL up front", async () => {
		const res = await auth.handler(
			new Request(
				`${AUTH}/steam/sign-in?callbackURL=${encodeURIComponent("https://evil.example/x")}`,
				{ headers: { origin: BASE } }
			)
		);
		expect(res.status).toBe(403);
	});

	test("happy path creates user, account and profile; replay fails; second sign-in reuses", async () => {
		const ctx = await auth.$context;
		// A legacy profile imported before the user ever signed in.
		// (the migration gives it a placeholder userId until the first sign-in).
		await ProfileModel.create({
			name: "Legacy Name",
			steamId: STEAM_ID,
			userId: new mongoose.Types.ObjectId(),
		});

		const s = await begin("/after");
		const res = await callback(s);
		expect(res.status).toBe(302);
		expect(res.headers.get("location")).toBe("/after");
		expect(res.headers.get("set-cookie") ?? "").toContain("hype.session_token");

		const account = await ctx.internalAdapter.findAccountByKey({
			accountId: STEAM_ID,
			providerId: "steam",
		});
		expect(account).not.toBeNull();
		const user = await ctx.internalAdapter.findUserById(account?.userId ?? "");
		expect(user?.email).toBe(`${STEAM_ID}@steam.invalid`);

		const profiles = await ProfileModel.find({ steamId: STEAM_ID }).lean();
		expect(profiles).toHaveLength(1);
		expect(String(profiles[0]?.userId)).toBe(user?.id ?? "");
		expect(profiles[0]?.name).toBe("Legacy Name");

		// The consumed state cannot be replayed (same cookie, same assertion).
		const replay = await callback(s);
		expect(errorOf(replay)).toBe("steam_state_expired");

		// A fresh sign-in reuses the same user/account/profile.
		const again = await callback(await begin("/after"));
		expect(again.headers.get("location")).toBe("/after");
		const users = await mongoose.connection
			.collection("user")
			.countDocuments({ email: `${STEAM_ID}@steam.invalid` });
		expect(users).toBe(1);
		const accounts = await mongoose.connection
			.collection("account")
			.countDocuments({ accountId: STEAM_ID, providerId: "steam" });
		expect(accounts).toBe(1);
		expect(await ProfileModel.countDocuments({ steamId: STEAM_ID })).toBe(1);
	});

	// A repeated openid.* field must refuse the callback: `URLSearchParams.get`
	// reads the first value and a form body built with `set` keeps the last, so
	// the local checks and Steam could otherwise see two different SteamIDs.
	test.each([
		[
			"before",
			(genuine: string) => `${otherPair("openid.claimed_id")}&${genuine}`,
		],
		[
			"after",
			(genuine: string) => `${genuine}&${otherPair("openid.claimed_id")}`,
		],
		[
			"before, with an encoded dot in the key",
			(genuine: string) => `${otherPair("openid%2Eclaimed_id")}&${genuine}`,
		],
		[
			"after, with an encoded dot in the key",
			(genuine: string) => `${genuine}&${otherPair("openid%2Eclaimed_id")}`,
		],
	] as const)(
		"rejects another SteamID placed %s the genuine values",
		async (_where, build) => {
			const s = await begin();
			const res = await rawCallback(s, build);
			expect(res.status).toBe(302);
			expect(errorOf(res)).toBe("steam_verification_failed");
			expect(res.headers.get("set-cookie") ?? "").not.toContain(
				"session_token"
			);
			expect(steam.calls).toBe(0);
			const accounts = await mongoose.connection
				.collection("account")
				.countDocuments({ accountId: OTHER_STEAM_ID, providerId: "steam" });
			expect(accounts).toBe(0);
		}
	);
});

// #458: the site is also served on a second hostname (hype.titan.tf). The
// state cookie is host-only and Steam returns to BETTER_AUTH_URL's host, so a
// sign-in started there always failed with steam_state_mismatch, silently.
describe("sign-in started on another hostname", () => {
	const OTHER_HOST = "hype.example.test";

	const startVia = (host: string, query: string) =>
		auth.handler(
			new Request(`${AUTH}/steam/sign-in?${query}`, {
				headers: { origin: BASE, "x-forwarded-host": host },
			})
		);

	test("hops to BETTER_AUTH_URL's host first, then signs in there", async () => {
		const errorCallbackURL = "/login?callbackURL=%2Fafter";
		const query = new URLSearchParams({
			callbackURL: "/after",
			errorCallbackURL,
		});
		const hop = await startVia(OTHER_HOST, query.toString());
		expect(hop.status).toBe(302);
		// No state is issued on the wrong host.
		expect(hop.headers.get("set-cookie") ?? "").not.toContain("steam_state");
		const next = new URL(hop.headers.get("location") ?? "");
		expect(`${next.origin}${next.pathname}`).toBe(`${AUTH}/steam/sign-in`);
		expect(next.searchParams.get("callbackURL")).toBe("/after");
		expect(next.searchParams.get("errorCallbackURL")).toBe(errorCallbackURL);
		expect(next.searchParams.get("canonical")).toBe("1");

		// The browser follows it: now on the canonical host (as the web app's
		// /api rewrite reports it), so the state cookie lands where Steam returns.
		const start = await startVia(next.host, next.searchParams.toString());
		expect(start.status).toBe(302);
		const steamUrl = new URL(start.headers.get("location") ?? "");
		expect(steamUrl.origin + steamUrl.pathname).toBe(STEAM_OPENID_ENDPOINT);
		const returnTo = steamUrl.searchParams.get("openid.return_to") ?? "";
		expect(returnTo.startsWith(`${AUTH}/steam/callback?state=`)).toBe(true);
		const cookie = (start.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
		const state = new URL(returnTo).searchParams.get("state") ?? "";
		const res = await callback({ cookie, returnTo, state });
		expect(res.status).toBe(302);
		expect(res.headers.get("location")).toBe("/after");
		expect(res.headers.get("set-cookie") ?? "").toContain("hype.session_token");
	});

	test("the same hostname on another port goes straight to Steam", async () => {
		const res = await startVia("localhost:3001", "callbackURL=%2Fafter");
		expect(res.status).toBe(302);
		expect(res.headers.get("location") ?? "").toStartWith(
			STEAM_OPENID_ENDPOINT
		);
		expect(res.headers.get("set-cookie") ?? "").toContain("steam_state");
	});

	test("a proxy that keeps reporting another host cannot loop the browser", async () => {
		const res = await startVia(OTHER_HOST, "callbackURL=%2Fafter&canonical=1");
		expect(res.status).toBe(302);
		expect(res.headers.get("location") ?? "").toStartWith(
			STEAM_OPENID_ENDPOINT
		);
	});

	test("the JSON entry point hands back the canonical sign-in URL", async () => {
		const res = await auth.handler(
			new Request(`${AUTH}/sign-in/steam`, {
				body: JSON.stringify({ callbackURL: "/after" }),
				headers: {
					"content-type": "application/json",
					origin: BASE,
					"x-forwarded-host": OTHER_HOST,
				},
				method: "POST",
			})
		);
		expect(res.status).toBe(200);
		const body = (await res.json()) as { url: string };
		expect(body.url).toBe(
			`${AUTH}/steam/sign-in?callbackURL=%2Fafter&canonical=1`
		);
	});
});

describe("sign-in errors land on a page that shows them", () => {
	test("a callback without its state cookie goes to /login", async () => {
		const s = await begin("/after");
		const res = await callback(s, {}, "");
		const location = new URL(res.headers.get("location") ?? "", BASE);
		expect(location.pathname).toBe("/login");
		expect(location.searchParams.get("error")).toBe("steam_state_mismatch");
	});

	// #2226: a return that came too late, or twice, forgot the player's page.
	test("a return that comes too late keeps where the player was going", async () => {
		const start = await auth.handler(
			new Request(
				`${AUTH}/steam/sign-in?${new URLSearchParams({
					callbackURL: "/after?tab=2",
					errorCallbackURL: "/login?callbackURL=%2Fafter%3Ftab%3D2",
				})}`,
				{ headers: { origin: BASE } }
			)
		);
		const back = start.headers
			.getSetCookie()
			.map((line) => line.split(";")[0] ?? "")
			.find((pair) => pair.includes("steam_back"));
		expect(back).toBeDefined();
		const returnTo =
			new URL(start.headers.get("location") ?? "").searchParams.get(
				"openid.return_to"
			) ?? "";
		const state = new URL(returnTo).searchParams.get("state") ?? "";
		const late = { cookie: back ?? "", returnTo, state };
		expect((await callback(late)).headers.get("location")).toBe(
			"/login?callbackURL=%2Fafter%3Ftab%3D2&error=steam_state_mismatch"
		);

		// The page is signed: one somebody else wrote is not used.
		const forged = `${late.cookie.slice(0, -6)}AAAAA%3D`;
		expect((await callback(late, {}, forged)).headers.get("location")).toBe(
			"/login?error=steam_state_mismatch"
		);
	});

	test("a second return of a player who is signed in goes to their page", async () => {
		const s = await begin("/after");
		const start = await auth.handler(
			new Request(`${AUTH}/steam/sign-in?callbackURL=%2Fafter`, {
				headers: { origin: BASE },
			})
		);
		const signedIn = await callback(s);
		const cookie = [start, signedIn]
			.flatMap((res) => res.headers.getSetCookie())
			.map((line) => line.split(";")[0] ?? "")
			.filter((pair) => !(pair.includes("steam_state") || pair.endsWith("=")))
			.join("; ");
		expect(cookie).toContain("session_token");
		const again = await callback(s, {}, cookie);
		expect(again.status).toBe(302);
		expect(again.headers.get("location")).toBe("/after");
		expect(again.headers.get("set-cookie") ?? "").not.toContain(
			"session_token"
		);
	});

	test("an app's sign-in leaves no page behind", async () => {
		const start = await auth.handler(
			new Request(
				`${AUTH}/steam/sign-in?${new URLSearchParams({
					callbackURL: "hype://auth",
					codeChallenge: "a".repeat(43),
					codeChallengeMethod: "S256",
				})}`,
				{ headers: { origin: BASE } }
			)
		);
		expect(start.status).toBe(302);
		const back = start.headers
			.getSetCookie()
			.find((line) => line.includes("steam_back"));
		expect(back ?? "steam_back=;").toContain("steam_back=;");
	});

	test("the web's errorCallbackURL keeps where the player was going", async () => {
		const res0 = await auth.handler(
			new Request(
				`${AUTH}/steam/sign-in?${new URLSearchParams({
					callbackURL: "/after",
					errorCallbackURL: "/login?callbackURL=%2Fafter",
				})}`,
				{ headers: { origin: BASE } }
			)
		);
		const returnTo =
			new URL(res0.headers.get("location") ?? "").searchParams.get(
				"openid.return_to"
			) ?? "";
		const cookie = (res0.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
		const state = new URL(returnTo).searchParams.get("state") ?? "";
		steam.verdict = "is_valid:false";
		const res = await callback({ cookie, returnTo, state });
		expect(res.headers.get("location")).toBe(
			"/login?callbackURL=%2Fafter&error=steam_verification_failed"
		);
	});
});

// After the sign-in cases, which expect a fresh database.
linkedAccountCases();
