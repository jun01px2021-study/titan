// GET /players/:id/launcher (#45): a live launcher sign-in is a yes, a browser,
// an expired or a staff session is a no, and only the player's server may ask.
import { beforeAll, beforeEach, expect, test } from "bun:test";

import { SessionModel, UserModel } from "@hype/db";
import type { PlayerLauncherResponse } from "@hype/game-contract";

import type { App } from "../../../app";
import { createSimServer } from "../testing/sim";
import { A, B, getJson, resetPlayersChat, setupPlayersChat } from "./testing";

const DAY_MS = 86_400_000;

let app: App;

beforeAll(async () => {
	app = await setupPlayersChat();
}, 120_000);

beforeEach(async () => {
	await resetPlayersChat();
});

async function signIn(
	token: string,
	userAgent: string,
	extra: { expiresAt?: Date; impersonatedBy?: string } = {}
): Promise<void> {
	await UserModel.updateOne(
		{ steamId: A },
		{ $setOnInsert: { email: `${A}@example.test`, name: "Alpha" } },
		{ upsert: true }
	);
	const user = await UserModel.findOne({ steamId: A }).lean();
	if (!user?._id) {
		throw new Error("the test user is missing");
	}
	await SessionModel.create({
		expiresAt: new Date(Date.now() + DAY_MS),
		token,
		userAgent,
		userId: user._id,
		...extra,
	});
}

test("only a live launcher sign-in counts as having the launcher", async () => {
	const sim = await createSimServer(app);
	sim.connect(A, "Alpha");
	await sim.heartbeat();
	await sim.flush();
	const read = async () => {
		const res = await getJson<PlayerLauncherResponse>(
			sim,
			`/players/${A}/launcher`
		);
		expect(res.status).toBe(200);
		return res.body.launcher;
	};

	expect(await read()).toBe(false);
	await signIn("browser", "Mozilla/5.0 (Windows NT 10.0; Win64; x64)");
	await signIn("expired", "TitanDesktop/1.0.0", {
		expiresAt: new Date(Date.now() - DAY_MS),
	});
	await signIn("staff", "TitanDesktop/1.0.0", { impersonatedBy: "staff" });
	expect(await read()).toBe(false);
	await signIn("launcher", "TitanDesktop/1.0.0");
	expect(await read()).toBe(true);
});

test("a server cannot ask about a player who is not on it", async () => {
	const sim = await createSimServer(app);
	const res = await getJson(sim, `/players/${B}/launcher`);
	expect(res.status).toBe(403);
});
