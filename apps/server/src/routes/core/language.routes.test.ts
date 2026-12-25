// The language of the site saved on the account (#223): PATCH
// /api/core/settings/general stores it, /settings and /me give it back.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createHmac } from "node:crypto";
import type { Me, SettingsResponse } from "@hype/contracts/core";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";

const { mongoose, ProfileModel, SessionModel, UserModel } = await import(
	"@hype/db"
);
const { createApp } = await import("../../app");
const { auth } = await import("../../services");
const { ENV } = await import("../../env.server");

const app = createApp();
const ORIGIN = new URL(ENV.BETTER_AUTH_URL).origin;
const STEAM_ID = "76561198310900001";

let cookie = "";

const call = (method: string, path: string, body?: unknown) =>
	app.request(`/api/core${path}`, {
		...(body === undefined ? {} : { body: JSON.stringify(body) }),
		headers: { "content-type": "application/json", cookie, origin: ORIGIN },
		method,
	});

/** What the settings page and the website's shell read. */
async function saved() {
	const settings = (await (
		await call("GET", "/settings")
	).json()) as SettingsResponse;
	const me = (await (await call("GET", "/me")).json()) as Me;
	return { me: me.language, settings: settings.general.language };
}

beforeAll(async () => {
	await resetTestDatabase();
	await Promise.all([
		UserModel.init(),
		ProfileModel.init(),
		SessionModel.init(),
	]);
	const ctx = await auth.$context;
	const user = await ctx.internalAdapter.createUser(
		{
			email: `${STEAM_ID}@steam.invalid`,
			emailVerified: false,
			name: "language",
			steamId: STEAM_ID,
		},
		{ method: "admin" }
	);
	await ProfileModel.create({
		name: "language",
		steamId: STEAM_ID,
		userId: new mongoose.Types.ObjectId(user.id),
	});
	const session = await ctx.internalAdapter.createSession(user.id);
	const signature = createHmac("sha256", ENV.BETTER_AUTH_SECRET)
		.update(session.token)
		.digest("base64");
	cookie = `hype.session_token=${encodeURIComponent(`${session.token}.${signature}`)}`;
}, 60_000);

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

describe("the language of the account", () => {
	test("follows the browser until one is picked", async () => {
		expect(await saved()).toEqual({ me: null, settings: "" });
	});

	test("is saved, and empty goes back to the browser", async () => {
		const pick = await call("PATCH", "/settings/general", { language: "de" });
		expect(pick.status).toBe(200);
		expect(await saved()).toEqual({ me: "de", settings: "de" });

		const auto = await call("PATCH", "/settings/general", { language: "" });
		expect(auto.status).toBe(200);
		expect(await saved()).toEqual({ me: null, settings: "" });
	});

	test("another setting leaves it alone", async () => {
		await call("PATCH", "/settings/general", { language: "pl" });
		await call("PATCH", "/settings/general", { statusText: "hello" });
		expect(await saved()).toEqual({ me: "pl", settings: "pl" });
	});

	test.each(["xx", "DE", "de-DE", null, 1])(
		"a language the site does not know is refused: %p",
		async (language) => {
			const res = await call("PATCH", "/settings/general", { language });
			expect(res.status).toBe(400);
		}
	);
});
