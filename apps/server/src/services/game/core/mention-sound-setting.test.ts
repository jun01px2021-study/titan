// A mention sound that staff switched off plays Titan's own in game (#2013).
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { FeatureFlagModel } from "@hype/db";

import type { App } from "../../../app";
import { clearFlagsCache } from "../../core/flags";
import { clearGameDb, setupGameTests } from "../testing/setup";
import { createSimServer } from "../testing/sim";
import { A, type Sections } from "./protocol.fixtures";

let app: App;

beforeAll(async () => {
	app = await setupGameTests();
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
	await FeatureFlagModel.deleteMany({});
	clearFlagsCache();
});

async function connected() {
	const sim = await createSimServer(app);
	sim.connect(A);
	await sim.flush();
	const settings = async () => {
		const snap = await sim.snapshot(A);
		return ((snap.body?.sections ?? {}) as Sections).settings;
	};
	return { settings, sim };
}

describe("a mention sound in game", () => {
	test("a mention sound staff switched off plays Titan's own (#2013)", async () => {
		const { settings, sim } = await connected();
		sim.emit("player.settings.set", A, { patch: { mentionSound: 3 } });
		await sim.flush();
		expect(await settings()).toMatchObject({ mentionSound: 3 });
		await FeatureFlagModel.create({
			enabled: false,
			key: "mentionSoundDiscord",
		});
		clearFlagsCache();
		expect(await settings()).toMatchObject({ mentionSound: 0 });
		// Nobody can pick it while it is off; the other sounds still work.
		sim.emit("player.settings.set", A, { patch: { mentionSound: 5 } });
		await sim.flush();
		sim.emit("player.settings.set", A, { patch: { mentionSound: 3 } });
		await sim.flush();
		expect(await settings()).toMatchObject({ mentionSound: 5 });
	});
});
