// "Interested" (#1922) ends when the player joins or leaves a server, through
// the real game API: the plugin's session events, and no others.
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { mongoose, ServerInterestModel } from "@hype/db";

import type { App } from "../../../app";
import { clearGameDb, setupGameTests } from "../../game/testing/setup";
import { createSimServer } from "../../game/testing/sim";

const A = "76561198000019221";
const B = "76561198000019222";
const MINUTE_MS = 60_000;
const TARGET = "mode:mvm-x1000";

let app: App;

beforeAll(async () => {
	app = await setupGameTests(["ServerInterest"]);
}, 120_000);

beforeEach(clearGameDb);

/** They pressed `minutes` ago (below 0: after what happens next). */
const press = (steamId: string, minutes: number, target = TARGET) => {
	const createdAt = new Date(Date.now() - minutes * MINUTE_MS);
	return ServerInterestModel.create({
		createdAt,
		expiresAt: new Date(createdAt.getTime() + 60 * MINUTE_MS),
		steamId,
		target,
		userId: new mongoose.Types.ObjectId(),
	});
};

const interested = async () =>
	(await ServerInterestModel.find().sort({ steamId: 1, target: 1 }).lean()).map(
		({ steamId, target }) => `${steamId} ${target}`
	);

describe("interest and the game's sessions", () => {
	test("joining a server ends all of the player's, and nobody else's", async () => {
		const server = await createSimServer(app);
		await press(A, 1);
		await press(A, 2, "mission:mvm_decoy/mvm_decoy_advanced2");
		await press(B, 1);
		server.connect(A);
		await server.flush();
		expect(await interested()).toEqual([`${B} ${TARGET}`]);
	});

	test("leaving a server ends it, a map change does not", async () => {
		const server = await createSimServer(app);
		server.connect(A);
		await server.flush();
		await press(A, 1);
		server.mapChange("cp_dustbowl");
		await server.flush();
		expect(await interested()).toEqual([`${A} ${TARGET}`]);
		server.disconnect(A);
		await server.flush();
		expect(await interested()).toEqual([]);
	});

	test("an event from before the press does not end it", async () => {
		const server = await createSimServer(app);
		await press(A, -1);
		server.connect(A);
		await server.flush();
		expect(await interested()).toEqual([`${A} ${TARGET}`]);
	});
});
