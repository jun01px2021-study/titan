// Login with Titan (#539) over HTTP, the way another site and a player's
// browser do it: register an app, ask, agree, exchange the code, read the
// player. Import it only after the test file has set `DATABASE_URL`.
import { createHash, randomBytes } from "node:crypto";
import type { OauthAppSecret } from "@hype/contracts/oauth-apps";

import { routeHarness, type TestUser } from "./route-harness";
import { idempotencyKeyFor } from "./test-client";

export const REDIRECT = "https://frags.example/callback";

export interface TestApp {
	clientId: string;
	clientSecret: string;
}

interface TokenAnswer {
	access_token?: string;
	error?: string;
	id_token?: string;
	refresh_token?: string;
	scope?: string;
}

const AUTH = "/api/auth/oauth2";

export const newPkce = () => {
	const verifier = randomBytes(32).toString("base64url");
	return {
		challenge: createHash("sha256").update(verifier).digest("base64url"),
		verifier,
	};
};

export async function oauthHarness() {
	const harness = await routeHarness();
	const { app, origin } = harness;

	/** One of our own routes, as a signed-in player; a change sends a fresh key. */
	const call = (
		user: TestUser | null,
		method: string,
		path: string,
		body?: unknown,
		headers: Record<string, string> = {}
	) => {
		const key = idempotencyKeyFor(method, undefined);
		return app.request(path, {
			...(body === undefined ? {} : { body: JSON.stringify(body) }),
			headers: {
				"content-type": "application/json",
				origin,
				...(user ? { cookie: user.cookie } : {}),
				...(key ? { "idempotency-key": key } : {}),
				...headers,
			},
			method,
		});
	};

	async function registerApp(
		owner: TestUser,
		name = "Frag Tracker"
	): Promise<TestApp> {
		const res = await call(owner, "POST", "/api/oauth-apps", {
			name,
			redirectUris: [REDIRECT],
			website: "https://frags.example",
		});
		if (res.status !== 201) {
			throw new Error(`register: ${res.status} ${await res.text()}`);
		}
		const { app: made, clientSecret } = (await res.json()) as OauthAppSecret;
		return { clientId: made.clientId, clientSecret };
	}

	/** Where the provider sends the browser (a 302, or `url` in the body). */
	async function targetOf(res: Response): Promise<URL> {
		const location = res.headers.get("location");
		if (location) {
			return new URL(location, origin);
		}
		const text = await res.text();
		const { url } = JSON.parse(text) as { url?: string };
		if (!url) {
			throw new Error(`no redirect: ${res.status} ${text}`);
		}
		return new URL(url, origin);
	}

	/** The browser opens the sign-in address; `undefined` drops a field. */
	async function authorize(
		user: TestUser | null,
		clientId: string,
		fields: Record<string, string | undefined> = {}
	): Promise<URL> {
		const query = new URLSearchParams();
		const all: Record<string, string | undefined> = {
			client_id: clientId,
			code_challenge_method: "S256",
			redirect_uri: REDIRECT,
			response_type: "code",
			scope: "openid profile",
			state: "state-1",
			...fields,
		};
		for (const [key, value] of Object.entries(all)) {
			if (value !== undefined) {
				query.set(key, value);
			}
		}
		return await targetOf(
			await app.request(`${AUTH}/authorize?${query}`, {
				headers: user ? { cookie: user.cookie } : {},
			})
		);
	}

	/** The player's answer on the consent page. */
	async function answerConsent(user: TestUser, page: URL, accept: boolean) {
		return await targetOf(
			await call(user, "POST", `${AUTH}/consent`, {
				accept,
				oauth_query: page.search.slice(1),
			})
		);
	}

	/** Ask, agree when asked: a fresh code and its verifier. */
	async function signIn(user: TestUser, clientId: string) {
		const { challenge, verifier } = newPkce();
		let target = await authorize(user, clientId, { code_challenge: challenge });
		if (target.pathname === "/connect/authorize") {
			target = await answerConsent(user, target, true);
		}
		const code = target.searchParams.get("code");
		if (!code) {
			throw new Error(`no code: ${target}`);
		}
		return { code, target, verifier };
	}

	/** The site's own server asks for a token; no cookie, no origin. */
	async function token(by: TestApp, fields: Record<string, string>) {
		const basic = Buffer.from(`${by.clientId}:${by.clientSecret}`).toString(
			"base64"
		);
		const res = await app.request(`${AUTH}/token`, {
			body: new URLSearchParams(fields).toString(),
			headers: {
				authorization: `Basic ${basic}`,
				"content-type": "application/x-www-form-urlencoded",
			},
			method: "POST",
		});
		return { body: (await res.json()) as TokenAnswer, status: res.status };
	}

	const exchange = (
		by: TestApp,
		{ code, verifier }: { code: string; verifier: string },
		fields: Record<string, string> = {}
	) =>
		token(by, {
			code,
			code_verifier: verifier,
			grant_type: "authorization_code",
			redirect_uri: REDIRECT,
			...fields,
		});

	const userinfo = (accessToken = "") =>
		app.request(`${AUTH}/userinfo`, {
			headers: { authorization: `Bearer ${accessToken}` },
		});

	/** The app's own token for /api/v1. */
	async function appToken(by: TestApp): Promise<string> {
		const { body, status } = await token(by, {
			grant_type: "client_credentials",
		});
		if (!body.access_token) {
			throw new Error(`app token: ${status} ${JSON.stringify(body)}`);
		}
		return body.access_token;
	}

	return {
		...harness,
		answerConsent,
		appToken,
		authorize,
		call,
		exchange,
		registerApp,
		signIn,
		token,
		userinfo,
	};
}
