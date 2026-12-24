// The versions an MvM run was played on (#1845): saved with each wave and run,
// also when it does not count, and a run from an older plugin is saved without.
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import { NovusMissionCompletionModel, NovusWaveModel } from "@hype/db";

import type { App } from "../../../app";
import { A, complete, mvmServer, playWaves, RUN, run } from "../testing/mvm";
import { clearGameDb, setupGameTests } from "../testing/setup";

let app: App;

setDefaultTimeout(30_000);

beforeAll(async () => {
	app = await setupGameTests([
		"NovusMap",
		"NovusMission",
		"NovusMissionCompletion",
		"NovusSession",
		"NovusStarTimes",
		"NovusWave",
	]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
});

const versions = (x1000: number, ...more: number[]) => ({
	lists: [
		...[x1000, ...more].map((version) => ({ list: "x1000", version })),
		{ list: "x1000-mvm", version: 0 },
	],
	mission: "3fa9c01e",
	server: "3.2.2.793",
});

const wave = (sessionKey: string, extra: Record<string, unknown> = {}) => ({
	...RUN,
	durationSec: 90,
	players: [{ class: 1, steamId: A }],
	sessionKey,
	success: true,
	wave: 1,
	x1000: true,
	...extra,
});

const savedWave = () => NovusWaveModel.findOne({}).sort({ _id: -1 }).lean();

describe("the versions of a run", () => {
	test("are on its waves and on the finished run", async () => {
		const sim = await mvmServer(app);
		await run(sim, "mvm.wave", wave("session-one", { versions: versions(2) }));
		const saved = {
			listVersions: ["x1000:2", "x1000-mvm:0"],
			missionHash: "3fa9c01e",
			serverVersion: "3.2.2.793",
			unranked: "",
		};
		expect(await savedWave()).toMatchObject(saved);
		await run(
			sim,
			"mvm.mission.complete",
			complete("session-one", { versions: versions(2) })
		);
		for (const row of await NovusMissionCompletionModel.find({}).lean()) {
			expect(row).toMatchObject(saved);
		}
	});

	test("a run on the game's own weapons has an empty list, not an unknown one", async () => {
		const sim = await mvmServer(app);
		await run(
			sim,
			"mvm.wave",
			wave("session-one", { versions: { lists: [] }, x1000: false })
		);
		expect(await savedWave()).toMatchObject({ listVersions: [] });
	});

	test("an older plugin sends none: the run is saved and ranked", async () => {
		const sim = await mvmServer(app);
		await playWaves(sim, "session-one");
		await run(sim, "mvm.mission.complete", complete("session-one"));
		const rows = await Promise.all([
			savedWave(),
			NovusMissionCompletionModel.findOne({}).lean(),
		]);
		for (const row of rows) {
			expect(row).toMatchObject({ unranked: "" });
			expect(row).not.toHaveProperty("listVersions");
			expect(row).not.toHaveProperty("missionHash");
			expect(row).not.toHaveProperty("serverVersion");
		}
	});

	test("a list that changed in the middle: both versions, and no rank", async () => {
		const sim = await mvmServer(app);
		expect(
			await run(
				sim,
				"mvm.wave",
				wave("session-one", { versions: versions(1, 2) })
			)
		).toMatchObject({ record: false });
		expect(await savedWave()).toMatchObject({
			listVersions: ["x1000:1", "x1000:2", "x1000-mvm:0"],
			unranked: "settings",
		});
	});

	test("an invalid run has them too", async () => {
		const sim = await mvmServer(app);
		await run(
			sim,
			"mvm.wave",
			wave("session-one", {
				invalid: { reason: "cash", wave: 1 },
				versions: versions(2),
			})
		);
		expect(await savedWave()).toMatchObject({
			invalid: "cash",
			listVersions: ["x1000:2", "x1000-mvm:0"],
		});
	});

	test("a new version does not reset the record", async () => {
		const sim = await mvmServer(app);
		await run(sim, "mvm.wave", wave("session-one", { versions: versions(1) }));
		expect(
			await run(
				sim,
				"mvm.wave",
				wave("session-two", { durationSec: 95, versions: versions(2) })
			)
		).toMatchObject({ best: 90, record: false });
	});
});
