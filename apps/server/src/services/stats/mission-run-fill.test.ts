// bun test apps/server/src/services/stats/mission-run-fill.test.ts
// Runs from before #1893 get their server from the kept wave events and their
// classes from their waves; what nobody recorded stays without a value.
import { expect, test } from "bun:test";
import {
	GameEventModel,
	NovusMissionCompletionModel,
	NovusWaveModel,
} from "@hype/db";

import { fillMissionRuns } from "./mission-run-fill";
import { ago, ObjectId, setupStatsDatabase } from "./stats.fixtures";

setupStatsDatabase();

const A = "76561198600000001";
const B = "76561198600000002";
const HOUR = 3_600_000;

let seq = 0;
const saveEvent = (
	serverId: unknown,
	sessionId: unknown,
	status = "applied"
) => {
	seq += 1;
	return GameEventModel.collection.insertOne({
		class: "progress",
		eventId: `install:${seq}`,
		installId: "install",
		receivedAt: ago(HOUR),
		result: { sessionId: String(sessionId) },
		seq,
		serverId,
		status,
		type: "mvm.wave",
	});
};

const saveRun = async (
	sessionId: unknown,
	waves: { class: number; classes?: number[]; steamId: string }[],
	extra: object = {}
) => {
	await NovusMissionCompletionModel.collection.insertMany(
		[A, B].map((steamId) => ({
			completedAt: ago(HOUR),
			map: "mvm_coaltown",
			sessionId,
			steamId,
			time: 300,
			...extra,
		}))
	);
	if (waves.length === 0) {
		return;
	}
	await NovusWaveModel.collection.insertMany(
		waves.map((row, index) => ({
			playedAt: ago(HOUR),
			sessionId,
			wave: index + 1,
			...row,
		}))
	);
};

const runRow = (sessionId: InstanceType<typeof ObjectId>, steamId: string) =>
	NovusMissionCompletionModel.findOne({ sessionId, steamId }).lean();

test("the server and the classes are filled once, and only where they are known", async () => {
	const [known, unknown, kept] = [
		new ObjectId(),
		new ObjectId(),
		new ObjectId(),
	];
	const [server, other] = [new ObjectId(), new ObjectId()];
	await saveRun(known, [
		{ class: 7, steamId: A },
		{ class: 1, classes: [1, 3], steamId: A },
		{ class: 0, steamId: B },
	]);
	await saveRun(unknown, [{ class: 5, steamId: A }]);
	await saveRun(kept, [], { classes: [2], serverId: other });
	await Promise.all([
		saveEvent(server, known),
		saveEvent(server, unknown, "rejected"),
		saveEvent(server, kept),
	]);

	const all = { classes: 2, runServers: 2, waveServers: 3 };
	expect(await fillMissionRuns(false)).toEqual(all);
	expect(await runRow(known, A)).not.toHaveProperty("serverId");
	expect(await fillMissionRuns(true)).toEqual(all);

	expect(await runRow(known, A)).toMatchObject({
		classes: [1, 3, 7],
		serverId: server,
	});
	// The class of B was never recorded.
	expect(await runRow(known, B)).not.toHaveProperty("classes");
	expect(await runRow(unknown, A)).toMatchObject({ classes: [5] });
	expect(await runRow(unknown, A)).not.toHaveProperty("serverId");
	expect(await runRow(kept, A)).toMatchObject({
		classes: [2],
		serverId: other,
	});
	expect(await fillMissionRuns(true)).toEqual({
		classes: 0,
		runServers: 0,
		waveServers: 0,
	});
});
