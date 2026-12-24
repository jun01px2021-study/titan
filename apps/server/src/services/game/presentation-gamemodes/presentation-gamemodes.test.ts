// presentation-gamemodes domain suite (ARCHITECTURE.md §14.1 "every domain"):
// every event type (applied, rejected paths, duplicate / lost-response /
// concurrent delivery), last-write-wins against website stamps, the XP
// reasons, the `cosmetics` / `plus` / `dodgeball` sections, the `dodgeball` /
// `seasonal` server sections and the read endpoints.
//
// Run: TEST_DATABASE_URL=mongodb://127.0.0.1:27017/hype_test_game_presentation-gamemodes?replicaSet=rs0 \
//      bun test src/services/game/presentation-gamemodes
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import { ProfileModel } from "@hype/db";
import {
	CosmeticsSectionSchema,
	DodgeballSectionSchema,
	PlusSectionSchema,
} from "@hype/game-contract";

import type { App } from "../../../app";
import { clearGameDb, setupGameTests } from "../testing/setup";
import { createSimServer } from "../testing/sim";
import { resetDodgeballCaches } from "./dodgeball";
import { A, join, section } from "./presentation-gamemodes.fixtures";

let app: App;

// Cold runs build indexes and replica-set transactions; keep each test well clear of 5 s.
setDefaultTimeout(30_000);

beforeAll(async () => {
	app = await setupGameTests([
		"NovusMap",
		"NovusMission",
		"NovusMissionCompletion",
		"NovusSession",
		"NovusWave",
	]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
	resetDodgeballCaches();
});

/* --------------------------------- sections -------------------------------- */

describe("sections", () => {
	test("defaults parse, are deterministic (stable ETag) and public", async () => {
		const sim = await createSimServer(app);
		await join(sim, [A]);
		const first = await sim.snapshot(A, {
			sections: ["cosmetics", "plus", "dodgeball"],
		});
		expect(first.status).toBe(200);
		const s = first.body?.sections as Record<string, unknown>;
		expect(CosmeticsSectionSchema.parse(s.cosmetics).bodyColor).toEqual({
			b: 255,
			g: 255,
			r: 255,
		});
		expect(PlusSectionSchema.parse(s.plus).trailType).toBe(0);
		expect(DodgeballSectionSchema.parse(s.dodgeball).sr).toBe(0);
		const again = await sim.snapshot(A, {
			etag: first.etag ?? "",
			sections: ["cosmetics", "plus", "dodgeball"],
		});
		expect(again.status).toBe(304);
		// Public sections are served for a player of another server too.
		const other = await createSimServer(app);
		expect((await other.snapshot(A, { sections: ["cosmetics"] })).status).toBe(
			200
		);
	});

	test("legacy junk is sanitised in the plus section", async () => {
		const sim = await createSimServer(app);
		await join(sim, [A]);
		await ProfileModel.updateOne(
			{ steamId: A },
			{
				$set: {
					customTitleColor: "0xff00ff",
					"gameSettings.targetHudColor": "not-hex",
					trailColor: "#00ff00",
				},
			}
		);
		const body = PlusSectionSchema.parse(await section(sim, A, "plus"));
		expect(body.customTitleColor).toBe("FF00FF");
		expect(body.trailColor).toBe("00FF00");
		expect(body.targetHudColor).toBe("");
	});
});
