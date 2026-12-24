import { describe, expect, test } from "bun:test";

import { connectLoginPath } from "./connect-login";

const callbackOf = (path: string | null) =>
	new URL(path ?? "", "https://titan.example").searchParams.get("callbackURL");

describe("connectLoginPath", () => {
	test("goes back to the sign-in request, without the provider's signature", () => {
		const query = new URLSearchParams({
			ba_iat: "1",
			ba_param: "client_id",
			client_id: "titan_1",
			exp: "2",
			redirect_uri: "https://example.com/callback?a=1&b=2",
			sig: "abc",
			state: "s&t",
		});
		const back = new URL(
			callbackOf(connectLoginPath(query)) ?? "",
			"https://titan.example"
		);
		expect(back.pathname).toBe("/api/auth/oauth2/authorize");
		expect(Object.fromEntries(back.searchParams)).toEqual({
			client_id: "titan_1",
			redirect_uri: "https://example.com/callback?a=1&b=2",
			state: "s&t",
		});
	});

	test("a request too long to carry through Steam is refused", () => {
		const query = new URLSearchParams({ state: "x".repeat(2100) });
		expect(connectLoginPath(query)).toBeNull();
	});
});
