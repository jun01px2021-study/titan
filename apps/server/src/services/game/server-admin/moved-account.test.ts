// admin.unban and the bans section for the account a player was moved away
// from (#246).
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";

import { UserModel } from "@hype/db";

import type { App } from "../../../app";
import {
	MOD,
	PLAYER,
	resetServerAdmin,
	resultOf,
	sectionOf,
	setSiteRole,
	setupServerAdmin,
	staffed,
} from "./testing";

let app: App;

beforeAll(async () => {
	app = await setupServerAdmin();
}, 120_000);

beforeEach(async () => {
	await resetServerAdmin();
});

describe("an account a player was moved away from (#246)", () => {
	test("stays locked: no unban from the game, no matter what the mirror says", async () => {
		const sim = await staffed(app);
		await setSiteRole(MOD, "admin");
		await UserModel.updateOne(
			{ steamId: PLAYER },
			{ $set: { banned: true, movedAt: new Date() } }
		);
		const row = sim.emit("admin.unban", MOD, { targetSteamId: PLAYER });
		const flush = await sim.flush();
		expect(resultOf(sim, flush, row)).toMatchObject({
			code: "ACCOUNT_MOVED",
			status: "rejected",
		});
		expect((await UserModel.findOne({ steamId: PLAYER }).lean())?.banned).toBe(
			true
		);
		await UserModel.updateOne({ steamId: PLAYER }, { $set: { banned: false } });
		const snap = await sim.snapshot(PLAYER, { sections: ["bans"] });
		expect(sectionOf(snap, "bans")).toMatchObject({ banned: true });
	});
});
