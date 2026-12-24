// Lost trail presets (titantf/titan#374): save, load and delete with
// `plus.set {field: "lostPreset"}`, the limits, and that a preset never gives
// an effect of Titan+ to a player without it (#1817).
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";

import { GameCosmeticsModel } from "@hype/db";
import {
	LOST_PRESETS_MAX,
	LOST_TRAIL_PARTICLES,
	LOST_TRAIL_SPECIAL,
	LOST_TRAIL_TAUNT_FROM,
	type PlusSection,
	PlusSectionSchema,
} from "@hype/game-contract";

import type { App } from "../../../app";
import { clearGameDb, setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";
import { loadPlus } from "./plus";
import {
	A,
	B,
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

const [HAT] = LOST_TRAIL_PARTICLES;
const HAT_LAST = LOST_TRAIL_PARTICLES[LOST_TRAIL_TAUNT_FROM - 1] ?? "";
const TAUNT = LOST_TRAIL_PARTICLES[LOST_TRAIL_TAUNT_FROM];
const [SPECIAL] = LOST_TRAIL_SPECIAL;

const trail = (sim: SimServer, point: string, value: string | undefined) =>
	run(sim, "plus.set", A, { field: "lostTrail", point, value });
const preset = (sim: SimServer, action: string, name: string, player = A) =>
	run(sim, "plus.set", player, { action, field: "lostPreset", name });
const plus = async (sim: SimServer, player = A): Promise<PlusSection> =>
	PlusSectionSchema.parse(await section(sim, player, "plus"));
const names = async (sim: SimServer) =>
	(await plus(sim)).lostPresets.map(({ name }) => name);

describe("lost trail presets (#374)", () => {
	test("save, change, load and delete, without Titan+", async () => {
		const sim = await createSimServer(app);
		await join(sim, [A, B]);
		ok(await trail(sim, "all", HAT));
		ok(await trail(sim, "head", "Random"));
		expect(ok(await preset(sim, "save", "  My\u0007  setup "))).toEqual({
			applied: ["lostPresets"],
			ignored: [],
		});
		const saved = (await plus(sim)).lostTrails;
		expect(saved).toMatchObject({ head: "Random", lFoot: HAT, special: "" });
		expect((await plus(sim)).lostPresets).toEqual([
			{ name: "My setup", trails: saved },
		]);

		ok(await trail(sim, "all", ""));
		ok(await trail(sim, "back", HAT_LAST));
		ok(await preset(sim, "load", "my SETUP"));
		expect((await plus(sim)).lostTrails).toEqual(saved);
		// The preset is the player's own.
		expect((await plus(sim, B)).lostPresets).toEqual([]);

		ok(await preset(sim, "delete", "My setup"));
		const after = await plus(sim);
		expect(after.lostPresets).toEqual([]);
		expect(after.lostTrails).toEqual(saved);
		rejected(await preset(sim, "load", "My setup"), "PRESET_NOT_FOUND");
		rejected(await preset(sim, "delete", "My setup"), "PRESET_NOT_FOUND");
	});

	test("a preset also turns points off", async () => {
		const sim = await createSimServer(app);
		await join(sim, [A]);
		ok(await trail(sim, "head", HAT));
		ok(await preset(sim, "save", "Head"));
		ok(await trail(sim, "all", HAT_LAST));
		ok(await preset(sim, "load", "Head"));
		expect((await plus(sim)).lostTrails).toEqual({
			back: "",
			head: HAT,
			lFoot: "",
			lHand: "",
			rFoot: "",
			rHand: "",
			special: "",
		});
	});

	test("the same name replaces the preset in its place", async () => {
		const sim = await createSimServer(app);
		await join(sim, [A]);
		ok(await trail(sim, "all", HAT));
		ok(await preset(sim, "save", "One"));
		ok(await preset(sim, "save", "Two"));
		ok(await trail(sim, "all", HAT_LAST));
		ok(await preset(sim, "save", "ONE"));
		const { lostPresets } = await plus(sim);
		expect(lostPresets.map(({ name }) => name)).toEqual(["ONE", "Two"]);
		expect(lostPresets[0]?.trails.lFoot).toBe(HAT_LAST);
		expect(lostPresets[1]?.trails.lFoot).toBe(HAT);
	});

	test("limits: an empty setup, an empty name and a full list are refused", async () => {
		const sim = await createSimServer(app);
		await join(sim, [A]);
		rejected(await preset(sim, "save", "Nothing"), "PRESET_EMPTY");
		ok(await trail(sim, "lFoot", HAT));
		rejected(await preset(sim, "save", " \u0007 "), "INVALID_PAYLOAD");
		rejected(await preset(sim, "rename", "One"), "INVALID_PAYLOAD");
		for (let i = 1; i <= LOST_PRESETS_MAX; i += 1) {
			// biome-ignore lint/performance/noAwaitInLoops: one save after the other, as a player does it
			ok(await preset(sim, "save", `Setup ${i}`));
		}
		rejected(await preset(sim, "save", "One more"), "PRESETS_FULL");
		// Replacing one still works, and deleting one makes room.
		ok(await preset(sim, "save", "Setup 1"));
		ok(await preset(sim, "delete", "Setup 2"));
		ok(await preset(sim, "save", "One more"));
		const list = await names(sim);
		expect(list).toHaveLength(LOST_PRESETS_MAX);
		expect(list.at(-1)).toBe("One more");
	});

	test("without Titan+ a preset leaves its Titan+ effects out", async () => {
		const sim = await createSimServer(app);
		await join(sim, [A]);
		await givePlus(A);
		ok(await trail(sim, "all", TAUNT));
		ok(await trail(sim, "special", SPECIAL));
		ok(await preset(sim, "save", "All Titan+"));
		ok(await trail(sim, "rFoot", HAT_LAST));
		ok(await preset(sim, "save", "Mixed"));
		ok(await trail(sim, "all", HAT));
		ok(await trail(sim, "special", ""));
		await givePlus(A, -1);

		rejected(await preset(sim, "load", "All Titan+"), "PLUS_REQUIRED");
		expect(ok(await preset(sim, "load", "Mixed"))).toEqual({
			applied: ["lostTrails.rFoot"],
			ignored: [],
		});
		expect((await plus(sim)).lostTrails).toEqual({
			back: HAT,
			head: HAT,
			lFoot: HAT,
			lHand: HAT,
			rFoot: HAT_LAST,
			rHand: HAT,
			special: "",
		});

		// The preset keeps them for the next time the player has Titan+.
		await givePlus(A);
		ok(await preset(sim, "load", "All Titan+"));
		expect((await plus(sim)).lostTrails).toMatchObject({
			head: TAUNT,
			special: SPECIAL,
		});
	});

	test("a late event does not undo a newer save", async () => {
		const sim = await createSimServer(app);
		await join(sim, [A]);
		ok(await trail(sim, "lFoot", HAT));
		ok(await preset(sim, "save", "One"));
		await GameCosmeticsModel.updateOne(
			{ steamId: A },
			{ $set: { "lostPresets.0.savedAt": new Date(Date.now() + 60_000) } }
		);
		const late = { applied: [], ignored: ["lostPresets"] };
		expect(ok(await preset(sim, "save", "One"))).toEqual(late);
		expect(ok(await preset(sim, "delete", "One"))).toEqual(late);
		expect(await names(sim)).toEqual(["One"]);
	});

	test("the section lists only values and names it knows", async () => {
		const sim = await createSimServer(app);
		await join(sim, [A]);
		ok(await trail(sim, "lFoot", HAT));
		ok(await preset(sim, "save", "One"));
		await GameCosmeticsModel.updateOne(
			{ steamId: A },
			{
				$set: {
					"lostPresets.0.name": "One\u0007",
					"lostPresets.0.trails.back": "explosion_nuke",
				},
			}
		);
		const [one] = (await loadPlus(A, null)).lostPresets;
		expect(one?.name).toBe("One");
		expect(one?.trails).toMatchObject({ back: "", lFoot: HAT });
	});
});
