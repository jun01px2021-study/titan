// The Titan+ texts of the player settings: another chat title for RED and for
// BLU (#369) and the join message (#375). Who may save them, what stays when
// Titan+ ends and which texts are refused, through the real app.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mongoose, ProfileModel, SessionModel, UserModel } from "@hype/db";

import { clearTestDatabase, resetTestDatabase } from "../../testing/db";
import {
	type SessionUser,
	sessionUserFactory,
} from "../../testing/session-users";
import { loadTestApp } from "../../testing/test-app";
import { createTestClient, errorCode } from "../../testing/test-client";

const PATH = "/api/core/player-settings";
const DAY_MS = 86_400_000;

const { app, authEnv } = await loadTestApp();
const call = createTestClient(app, { origin: authEnv.origin });
const makeUser = sessionUserFactory(authEnv, {
	steamIdBase: 76_561_198_319_000_000n,
});

const plusUser = () =>
	makeUser("user", {
		profile: { plusUntil: new Date(Date.now() + 30 * DAY_MS) },
	});
const save = (user: SessionUser, body: unknown) =>
	call("PATCH", PATH, { body, user });
const profileOf = (user: SessionUser) =>
	ProfileModel.findOne({ userId: user.id }).lean();

beforeAll(async () => {
	await resetTestDatabase();
	await Promise.all([
		UserModel.init(),
		ProfileModel.init(),
		SessionModel.init(),
	]);
}, 60_000);

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

describe("Titan+ chat texts", () => {
	test("team titles and the join message are saved, and kept when Titan+ ends", async () => {
		const user = await plusUser();
		const sent = {
			chatRainbowName: true,
			customTitleBlu: "Blu Boss",
			customTitleRed: "Red Boss",
			customTitleRedColor: "FF0000",
			joinMessage: "{name} has arrived",
		};
		expect((await save(user, sent)).status).toBe(200);
		expect(await profileOf(user)).toMatchObject(sent);
		await ProfileModel.updateOne(
			{ userId: user.id },
			{ $set: { plusUntil: new Date(Date.now() - 1000) } }
		);
		const view = (await (await call("GET", PATH, { user })).json()) as {
			values: Record<string, unknown>;
		};
		expect(view.values).toMatchObject(sent);
		const locked = await save(user, { joinMessage: "" });
		expect(locked.status).toBe(403);
		const { error } = (await locked.json()) as {
			error: { details?: { keys?: string[] } };
		};
		expect(error.details?.keys).toEqual(["joinMessage"]);
	});

	test("a join message needs {name} and plain, allowed text", async () => {
		const user = await plusUser();
		const codeOf = async (joinMessage: string) => {
			const res = await save(user, { joinMessage });
			return res.status === 200 ? "ok" : await errorCode(res);
		};
		expect(await codeOf("I have arrived")).toBe("INVALID_TEXT");
		expect(await codeOf("{red}{name} has arrived")).toBe("INVALID_TEXT");
		expect(await codeOf(`{name} ${"x".repeat(64)}`)).toBe("VALIDATION_ERROR");
		expect((await profileOf(user))?.joinMessage).toBe("");
		expect(await codeOf("{name} has arrived")).toBe("ok");
		expect(await codeOf("")).toBe("ok");
		expect((await profileOf(user))?.joinMessage).toBe("");
	});
});
