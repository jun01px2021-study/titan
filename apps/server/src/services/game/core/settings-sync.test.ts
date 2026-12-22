// A setting changed on the website or in the launcher reaches the game: the
// snapshot holds the newest chat prefix and the write bumps the `settings` rev
// of the player, so a connected server reads it again (issue #668).
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { PLAYER_SETTING_DEFAULTS } from "@hype/contracts/player-settings";
import {
	GamePlayerRevModel,
	mongoose,
	ProfileModel,
	UserModel,
} from "@hype/db";
import { GAME_SETTING_KEYS } from "@hype/game-contract";

import type { App } from "../../../app";
import { savePlayerSettings } from "../../core/player-settings";
import { clearGameDb, setupGameTests } from "../testing/setup";
import { createSimServer } from "../testing/sim";
import { A, type Sections } from "./protocol.fixtures";
import { applyChanges } from "./rev-changes";
import { settingsBody } from "./settings";

let app: App;

beforeAll(async () => {
	app = await setupGameTests();
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
});

async function connected() {
	const sim = await createSimServer(app);
	sim.connect(A);
	await sim.flush();
	const settings = async () => {
		const snap = await sim.snapshot(A);
		return ((snap.body?.sections ?? {}) as Sections).settings;
	};
	const profile = await ProfileModel.findOne({ steamId: A }).lean();
	if (!profile) {
		throw new Error("no profile");
	}
	return { profileId: profile._id, settings, sim };
}

describe("settings from outside the game", () => {
	test("the game's defaults are the ones of the shared list", () => {
		const body = settingsBody(null) as Record<string, unknown>;
		const list = PLAYER_SETTING_DEFAULTS as Record<string, unknown>;
		for (const key of GAME_SETTING_KEYS) {
			if (key === "chatPrefix") {
				expect(body[key]).toBe(String(list[key]));
			} else if (key in list) {
				expect([key, body[key]]).toEqual([key, list[key]]);
			}
		}
	});

	test("MvM auto-upgrade is on until the player turns it off (#1327)", async () => {
		const { profileId, settings, sim } = await connected();
		expect(await settings()).toMatchObject({ mvmAutoUpgrade: true });
		// The database default of an older release: stored, but nobody chose it.
		await ProfileModel.updateOne(
			{ _id: profileId },
			{ $set: { "gameSettings.mvmAutoUpgrade": false } }
		);
		expect(await settings()).toMatchObject({ mvmAutoUpgrade: true });
		sim.emit("player.settings.set", A, { patch: { mvmAutoUpgrade: 0 } });
		await sim.flush();
		expect(await settings()).toMatchObject({ mvmAutoUpgrade: false });
		await savePlayerSettings(
			profileId,
			{ mvmAutoUpgrade: true },
			new Date(Date.now() + 1000)
		);
		expect(await settings()).toMatchObject({ mvmAutoUpgrade: true });
	});

	test("the side panel is on Auto until the player picks, in game or on the website (#1419)", async () => {
		const { profileId, settings, sim } = await connected();
		expect(await settings()).toMatchObject({ sidePanel: 1 });
		sim.emit("player.settings.set", A, { patch: { sidePanel: 0 } });
		await sim.flush();
		expect(await settings()).toMatchObject({ sidePanel: 0 });
		await savePlayerSettings(
			profileId,
			{ sidePanel: 1 },
			new Date(Date.now() + 1000)
		);
		expect(await settings()).toMatchObject({ sidePanel: 1 });
	});

	test("the snapshot holds the newest chat prefix, None included", async () => {
		const { profileId, settings, sim } = await connected();
		expect(await settings()).toMatchObject({ chatPrefix: "1", levelTiers: 1 });
		sim.emit("player.settings.set", A, { patch: { chatPrefix: "5" } });
		await sim.flush();
		expect(await settings()).toMatchObject({ chatPrefix: "5", levelTiers: 5 });
		await savePlayerSettings(
			profileId,
			{ chatPrefix: -1, radioVolume: 30 },
			new Date(Date.now() + 1000)
		);
		expect(await settings()).toMatchObject({
			chatPrefix: "-1",
			levelTiers: 1,
			radioVolume: 30,
		});
	});

	test("a game server stores only a chat prefix the player may pick (#729)", async () => {
		const { settings, sim } = await connected();
		sim.emit("player.settings.set", A, {
			patch: { chatPrefix: "23", levelTiers: 24 },
		});
		await sim.flush();
		expect(await settings()).toMatchObject({ chatPrefix: "1", levelTiers: 1 });
		await UserModel.updateOne({ steamId: A }, { $set: { role: "admin" } });
		sim.emit("player.settings.set", A, { patch: { chatPrefix: "23" } });
		await sim.flush();
		expect(await settings()).toMatchObject({
			chatPrefix: "23",
			levelTiers: 23,
		});
	});

	test("a website write bumps the settings rev", async () => {
		const { profileId } = await connected();
		const rev = async () =>
			(
				(await GamePlayerRevModel.findOne({ steamId: A }).lean())
					?.revs as unknown as Record<string, string> | undefined
			)?.settings;
		const change = (fields: Record<string, unknown>, second: number) =>
			applyChanges([
				{
					_id: { second },
					clusterTime: new mongoose.mongo.Timestamp({ i: 1, t: second }),
					documentKey: { _id: profileId },
					ns: { coll: ProfileModel.collection.collectionName },
					operationType: "update",
					updateDescription: { updatedFields: fields },
				},
			]);
		await change({ "settings.dark": 1 }, 1_900_000_000);
		expect(await rev()).not.toBe("1900000000000001");
		await change({ "gameSettings.snow": false }, 1_900_000_001);
		expect(await rev()).toBe("1900000001000001");
	});
});
