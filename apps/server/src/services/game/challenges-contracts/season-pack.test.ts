// The Smissmas season pack from the game server's side (#726): the section
// hands "Home for the Holidays" to the plugins with the law code `play_time`,
// the API takes the points titan-law sends for it (one per full minute
// played), and the rest of the pack keeps its progress.
import { expect, test } from "bun:test";

import {
	ChallengeModel,
	ChallengeSetModel,
	ChallengeSetRewardModel,
	LawModuleModel,
	StoreItemModel,
	UserChallengeModel,
} from "@hype/db";
import { ChallengesSectionSchema, LawFilterSchema } from "@hype/game-contract";

import { startLiveSets } from "../../challenges/auto-start";
import {
	ensureSeasonPack,
	GHOST_TOWN,
	SLENDER_FORTRESS,
	SMISSMAS_2026,
} from "../../challenges/season-pack";
import {
	A,
	counters,
	DAY,
	join,
	resultOf,
	sectionOf,
	setupSuite,
	suite,
} from "./challenges-contracts.fixtures";

setupSuite();

test("a minute played moves Home for the Holidays by one and nothing else", async () => {
	await LawModuleModel.insertMany(
		SMISSMAS_2026.challenges.map((c) => ({ code: c.module }))
	);
	const yesterday = new Date(Date.now() - DAY);
	await ensureSeasonPack(
		{
			...SMISSMAS_2026,
			expiresAt: new Date(Date.now() + DAY),
			unlockAt: yesterday,
		},
		yesterday
	);
	await join(A);
	await startLiveSets();
	const items = async () => {
		const snap = await suite.sim.snapshot(A, { sections: ["challenges"] });
		return ChallengesSectionSchema.parse(sectionOf(snap, "challenges")).items;
	};
	const before = await items();
	const id = (module: string) =>
		before.find((i) => i.module === module)?.id ?? "";
	expect(before.find((i) => i.module === "play_time")).toMatchObject({
		goal: 1200,
		name: "Home for the Holidays",
		progress: 0,
	});

	counters(A, { [`challenge:${id("kill")}`]: 7 });
	await suite.sim.flush();
	const event = counters(A, { [`challenge:${id("play_time")}`]: 1 });
	// The answer is lost and sent again: still one point.
	await suite.sim.flush({ dropResponse: true });
	const again = await suite.sim.flush();
	expect(again.results.get(event)?.status).toBe("duplicate");
	expect(
		resultOf<{ ignored: string[] }>(again.results.get(event)).ignored
	).toEqual([]);

	const progress = Object.fromEntries(
		(await items()).map((i) => [i.module, i.progress])
	);
	expect(progress).toEqual({
		assist: 0,
		heal: 0,
		kill: 7,
		play_time: 1,
		win_round: 0,
	});

	// The last minute of the 20 hours finishes it.
	await UserChallengeModel.updateOne(
		{ _id: id("play_time") },
		{ $set: { progress: 1199 } }
	);
	counters(A, { [`challenge:${id("play_time")}`]: 1 });
	await suite.sim.flush();
	expect(
		await UserChallengeModel.findById(id("play_time")).lean()
	).toMatchObject({ progress: 1200, status: "completed" });
});

test("the Slender Fortress pack is made once, on, with its rules and set bonus (#361)", async () => {
	await LawModuleModel.insertMany(
		["sf_finditem", "sf_escape", "play_time"].map((code) => ({ code }))
	);
	expect(await ensureSeasonPack(SLENDER_FORTRESS)).toMatchObject({
		created: false,
		missing: ["2302", "2303", "2518"],
		reason: "missing-items",
	});
	await StoreItemModel.insertMany(
		[2302, 2303, 2518].map((legacyId) => ({
			legacyId,
			name: `item ${legacyId}`,
		}))
	);
	const made = await ensureSeasonPack(SLENDER_FORTRESS);
	expect(made.created).toBe(true);
	expect(await ensureSeasonPack(SLENDER_FORTRESS)).toMatchObject({
		reason: "exists",
	});

	const set = await ChallengeSetModel.findOne({
		seasonKey: "slender-fortress",
	}).lean();
	expect(set).toMatchObject({ enabled: true, expiresAt: null });
	const challenges = await ChallengeModel.find({ setId: set?._id }).lean();
	const byName = new Map(challenges.map((c) => [c.name, c]));
	expect(challenges).toHaveLength(4);
	expect(byName.get("Five in the Dark")?.filter).toEqual({
		streak: { kind: "oneround", max: 4 },
		v: 1,
	});
	expect(byName.get("Graveyard Shift")?.filter).toEqual({
		gamemodes: { any: ["*slender fortress"] },
		v: 1,
	});
	expect(byName.get("Page Turner")?.filter).toBeUndefined();
	const rewards = await ChallengeSetRewardModel.find({
		setId: set?._id,
	}).lean();
	expect(rewards.map((r) => r.quantity).sort((a, b) => a - b)).toEqual([
		1, 1000, 20_000,
	]);
});

test("the live Slender Fortress set, made off, is switched on once and a later staff switch-off stays (#361)", async () => {
	await LawModuleModel.insertMany(
		["sf_finditem", "sf_escape", "play_time"].map((code) => ({ code }))
	);
	await StoreItemModel.insertMany(
		[2302, 2303, 2518].map((legacyId) => ({
			legacyId,
			name: `item ${legacyId}`,
		}))
	);
	// As it went live on 21 Dec: made off, untouched since.
	await ensureSeasonPack({ ...SLENDER_FORTRESS, enabled: false });
	const key = { seasonKey: "slender-fortress" };
	await ChallengeSetModel.updateOne(
		key,
		{ $set: { updatedAt: new Date("2026-12-21T07:40:00Z") } },
		{ timestamps: false }
	);
	const enabled = async () =>
		(await ChallengeSetModel.findOne(key).lean())?.enabled;

	expect(await ensureSeasonPack(SLENDER_FORTRESS)).toMatchObject({
		reason: "switched-on",
	});
	expect(await enabled()).toBe(true);
	expect(await ensureSeasonPack(SLENDER_FORTRESS)).toMatchObject({
		reason: "exists",
	});

	// Staff switch it off later: the job leaves it off.
	await ChallengeSetModel.updateOne(key, { $set: { enabled: false } });
	expect(await ensureSeasonPack(SLENDER_FORTRESS)).toMatchObject({
		reason: "exists",
	});
	expect(await enabled()).toBe(false);
});

test("the Ghost Town pack is made once, off, with every challenge on the Ghost Town map (#363)", async () => {
	await LawModuleModel.insertMany(
		["collect_soul", "kill", "reset_bomb", "win_wave"].map((code) => ({
			code,
		}))
	);
	await StoreItemModel.insertMany(
		[2302, 2303, 2518].map((legacyId) => ({
			legacyId,
			name: `item ${legacyId}`,
		}))
	);
	expect((await ensureSeasonPack(GHOST_TOWN)).created).toBe(true);
	expect(await ensureSeasonPack(GHOST_TOWN)).toMatchObject({
		reason: "exists",
	});

	const set = await ChallengeSetModel.findOne({
		seasonKey: "mvm-ghost-town",
	}).lean();
	expect(set).toMatchObject({ enabled: false, expiresAt: null });
	const challenges = await ChallengeModel.find({ setId: set?._id }).lean();
	expect(challenges).toHaveLength(4);
	for (const c of challenges) {
		expect(LawFilterSchema.parse(c.filter).maps?.any?.[0]).toMatchObject({
			match: "contains",
			pattern: "mvm_ghost_town",
		});
	}
	const robots = challenges.find((c) => c.name === "Exorcist");
	expect(LawFilterSchema.parse(robots?.filter).target).toMatchObject({
		kind: "robot",
	});
	expect(
		await ChallengeSetRewardModel.countDocuments({ setId: set?._id })
	).toBe(3);
});
