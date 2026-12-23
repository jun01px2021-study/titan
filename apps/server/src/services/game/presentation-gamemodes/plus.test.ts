// Titan+ in game: every perk a player sets with a command (`plus.set`), copying
// another player's lost trails, and the `plus` section the plugins read.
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
	LOST_TRAIL_PARTICLES,
	LOST_TRAIL_SPECIAL,
	PlusSectionSchema,
} from "@hype/game-contract";

import type { App } from "../../../app";
import { clearGameDb, setupGameTests } from "../testing/setup";
import { createSimServer } from "../testing/sim";
import {
	A,
	B,
	C,
	givePlus,
	join,
	ok,
	rejected,
	run,
	section,
} from "./presentation-gamemodes.fixtures";

let app: App;

setDefaultTimeout(30_000);

beforeAll(async () => {
	app = await setupGameTests();
}, 120_000);

beforeEach(clearGameDb);

describe("plus.set and plus.lostTrails.copy", () => {
	test("every field needs Titan+", async () => {
		const sim = await createSimServer(app);
		await join(sim, [A]);
		rejected(
			await run(sim, "plus.set", A, { field: "tag", value: "Boss" }),
			"PLUS_REQUIRED"
		);
	});

	test("tag, colours, trail and target HUD colour land in the plus section", async () => {
		const sim = await createSimServer(app);
		await join(sim, [A]);
		await givePlus(A);
		ok(
			await run(sim, "plus.set", A, {
				field: "tag",
				value: "  The\u0007 Boss  ",
			})
		);
		ok(await run(sim, "plus.set", A, { field: "tagColor", value: "#ff8800" }));
		ok(
			await run(sim, "plus.set", A, { field: "prefixColor", value: "8cc152" })
		);
		ok(await run(sim, "plus.set", A, { field: "trailType", value: 2 }));
		ok(await run(sim, "plus.set", A, { field: "trailColor", value: "00ff00" }));
		const hud = ok<{ applied: string[] }>(
			await run(sim, "plus.set", A, { field: "hudColor", value: "abcdef80" })
		);
		expect(hud.applied).toEqual(["targetHudColor"]);
		rejected(
			await run(sim, "plus.set", A, { field: "tagColor", value: "ff880080" }),
			"INVALID_PAYLOAD"
		);
		rejected(
			await run(sim, "plus.set", A, { field: "trailType", value: 9 }),
			"INVALID_PAYLOAD"
		);
		const body = PlusSectionSchema.parse(await section(sim, A, "plus"));
		expect(body).toMatchObject({
			chatPrefixColor: "8CC152",
			customTitle: "The Boss",
			customTitleColor: "FF8800",
			targetHudColor: "ABCDEF80",
			trailColor: "00FF00",
			trailType: 2,
		});
		const settings = (await section(sim, A, "settings")) as Record<
			string,
			unknown
		>;
		expect(settings.targetHudColor).toBe("ABCDEF80");
	});

	test("lost trails: one point, apply-to-all, special and allow-lists", async () => {
		const sim = await createSimServer(app);
		await join(sim, [A]);
		await givePlus(A);
		ok(
			await run(sim, "plus.set", A, {
				field: "lostTrail",
				point: "all",
				value: LOST_TRAIL_PARTICLES[3],
			})
		);
		ok(
			await run(sim, "plus.set", A, {
				field: "lostTrail",
				point: "back",
				value: "Random",
			})
		);
		ok(
			await run(sim, "plus.set", A, {
				field: "lostTrail",
				point: "special",
				value: LOST_TRAIL_SPECIAL[0],
			})
		);
		rejected(
			await run(sim, "plus.set", A, {
				field: "lostTrail",
				point: "special",
				value: LOST_TRAIL_PARTICLES[0],
			}),
			"INVALID_VALUE"
		);
		rejected(
			await run(sim, "plus.set", A, {
				field: "lostTrail",
				point: "lFoot",
				value: "explosion_nuke",
			}),
			"INVALID_VALUE"
		);
		const body = PlusSectionSchema.parse(await section(sim, A, "plus"));
		expect(body.lostTrails).toEqual({
			back: "Random",
			lFoot: LOST_TRAIL_PARTICLES[3],
			lHand: LOST_TRAIL_PARTICLES[3],
			rFoot: LOST_TRAIL_PARTICLES[3],
			rHand: LOST_TRAIL_PARTICLES[3],
			special: LOST_TRAIL_SPECIAL[0],
		});
	});

	test("last-write-wins against Profile.plusUpdatedAt (website edit newer)", async () => {
		const sim = await createSimServer(app);
		await join(sim, [A]);
		await givePlus(A);
		await ProfileModel.updateOne(
			{ steamId: A },
			{
				$set: {
					customTitle: "Website",
					"plusUpdatedAt.customTitle": new Date(Date.now() + 60_000),
				},
			}
		);
		const r = ok<{ applied: string[]; ignored: string[] }>(
			await run(sim, "plus.set", A, { field: "tag", value: "Game" })
		);
		expect(r).toEqual({ applied: [], ignored: ["customTitle"] });
		const p = await ProfileModel.findOne({ steamId: A }).lean();
		expect(p?.customTitle).toBe("Website");
	});

	test("copy takes the five particle points of a present player", async () => {
		const sim = await createSimServer(app);
		await join(sim, [A, B]);
		await givePlus(A);
		await givePlus(B);
		ok(
			await run(sim, "plus.set", B, {
				field: "lostTrail",
				point: "all",
				value: LOST_TRAIL_PARTICLES[7],
			})
		);
		ok(
			await run(sim, "plus.set", A, {
				field: "lostTrail",
				point: "special",
				value: LOST_TRAIL_SPECIAL[1],
			})
		);
		const r = ok<{ lostTrails: Record<string, string> }>(
			await run(sim, "plus.lostTrails.copy", A, { fromSteamId: B })
		);
		expect(r.lostTrails.lFoot).toBe(LOST_TRAIL_PARTICLES[7]);
		expect(r.lostTrails.back).toBe(LOST_TRAIL_PARTICLES[7]);
		expect(r.lostTrails.special).toBe(LOST_TRAIL_SPECIAL[1]);
		rejected(
			await run(sim, "plus.lostTrails.copy", A, { fromSteamId: A }),
			"INVALID_TARGET"
		);
		rejected(
			await run(sim, "plus.lostTrails.copy", A, { fromSteamId: C }),
			"NOT_PRESENT"
		);
	});
});
