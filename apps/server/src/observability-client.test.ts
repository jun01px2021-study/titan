// Client error reports, and Better Auth's origin check under test.
import { describe, expect, test } from "bun:test";

import {
	app,
	call,
	eventFor,
	makeUser,
	member,
	registerObservabilitySuite,
} from "./observability.fixtures";

registerObservabilitySuite();

describe("client error intake", () => {
	test("a boundary report becomes a warn event with the client's context", async () => {
		const res = await call("POST", "/api/core/client-errors", {
			body: {
				app: "web",
				digest: "4242",
				message: "Cannot read properties of undefined",
				requestId: "req-12345678",
				route: "/market?page=3",
			},
			headers: { "x-request-id": "client-error-0001" },
		});
		expect(res.status).toBe(204);
		const event = await eventFor("client-error-0001");
		expect(event.level).toBe("warn");
		expect(event.clientError).toMatchObject({
			app: "web",
			digest: "4242",
			requestId: "req-12345678",
			route: "/market",
		});
	});

	test("the extension popup reports without cookies from its own origin", async () => {
		const res = await app.request("/api/core/client-errors", {
			body: JSON.stringify({
				app: "extension",
				message: "popup crashed",
				version: "0.1.0",
			}),
			headers: {
				"content-type": "application/json",
				origin: "chrome-extension://abcdefghijklmnopabcdefghijklmnop",
				"x-request-id": "client-error-ext-0001",
			},
			method: "POST",
		});
		expect(res.status).toBe(204);
		const event = await eventFor("client-error-ext-0001");
		expect(event.clientError).toMatchObject({ app: "extension" });
	});

	test("a report carrying cookies still needs a trusted origin", async () => {
		const res = await app.request("/api/core/client-errors", {
			body: JSON.stringify({ app: "web", message: "x" }),
			headers: {
				"content-type": "application/json",
				cookie: member.cookie,
				origin: "https://evil.example",
			},
			method: "POST",
		});
		expect(res.status).toBe(403);
	});

	test("malformed reports are rejected", async () => {
		const res = await call("POST", "/api/core/client-errors", {
			body: { app: "toaster", message: "x" },
		});
		expect(res.status).toBe(400);
	});
});

describe("Better Auth origin check runs under NODE_ENV=test", () => {
	test("a cross-site state-changing auth POST is refused", async () => {
		const res = await app.request("/api/auth/sign-out", {
			body: "{}",
			headers: {
				"content-type": "application/json",
				cookie: member.cookie,
				origin: "https://evil.example",
			},
			method: "POST",
		});
		expect(res.status).toBe(403);
		const body = (await res.json()) as { code?: string };
		expect(body.code).toBe("INVALID_ORIGIN");
	});

	test("the same POST from the site origin is accepted", async () => {
		const user = await makeUser("user");
		const res = await call("POST", "/api/auth/sign-out", {
			body: {},
			user,
		});
		expect(res.status).toBe(200);
	});
});
