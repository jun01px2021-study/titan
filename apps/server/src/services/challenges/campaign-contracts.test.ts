// The contract of a campaign pack (#1627): every pack in play has one, once,
// with goals a server can count today; Hard packs, coded, player-made and
// battle pass packs stay out; it leaves the board with its pack and comes back
// with it, and one staff switched off stays off. What a goal counts is tested
// in ../game/challenges-contracts/mvm-packs.test.ts.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import {
	ChallengeCategoryModel,
	ChallengeModel,
	ChallengeSetModel,
	ContractModel,
	ContractTaskModel,
	GameContractMetaModel,
	GameContractRewardModel,
	LawModuleModel,
	mongoose,
	StoreItemModel,
} from "@hype/db";
import type { LawFilter } from "@hype/game-contract";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";
import {
	goalInPlay,
	type LiveServer,
	syncCampaignContracts,
} from "./campaign-contracts";
import { ensureMvmPacks, MVM_SETS } from "./mvm-packs";

setDefaultTimeout(60_000);

const DAY = 86_400_000;
// Later than any date the models fill in by themselves.
const NOW = new Date("2030-01-10T12:00:00Z");
const MVM_SERVER: LiveServer = { maps: ["mvm_bigrock"], tags: ["mvm"] };

const everything = () => true;
const nothing = () => false;

let modules = new Map<string, mongoose.Types.ObjectId>();
let categoryId = new mongoose.Types.ObjectId();

beforeAll(async () => {
	await mongoose.connect(SERVER_TEST_DB_URL);
	await resetTestDatabase();
	await ContractModel.init();
});

beforeEach(async () => {
	await clearTestDatabase();
	const rows = await LawModuleModel.insertMany(
		["kill", "play_time", "assist", "damage", "kill_skeleton"].map((code) => ({
			code,
		}))
	);
	modules = new Map(rows.map((m) => [String(m.code), m._id]));
	await StoreItemModel.insertMany([
		{ legacyId: 2301, name: "Credits", quality: "Mythic", type: "Display" },
		{ legacyId: 2302, name: "XP", quality: "Mythic", type: "Display" },
		{ legacyId: 2303, name: "Gems", quality: "Mythic", type: "Display" },
	]);
	const category = await ChallengeCategoryModel.create({
		enabled: true,
		name: "Winter Brawl",
	});
	categoryId = category._id;
});

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

const pack = (name: string, extra: Record<string, unknown> = {}) =>
	ChallengeSetModel.create({ categoryId, enabled: true, name, ...extra });

const challenge = (
	setId: mongoose.Types.ObjectId,
	code: string,
	points: number,
	extra: Record<string, unknown> = {}
) =>
	ChallengeModel.create({
		lawModuleId: modules.get(code),
		name: `${code} goal`,
		points,
		setId,
		...extra,
	});

const sync = (inPlay = everything) =>
	syncCampaignContracts(NOW, { inPlay, servers: [MVM_SERVER] });

const contractOf = async (campaignSetId: mongoose.Types.ObjectId) => {
	const row = await ContractModel.findOne({ campaignSetId }).lean();
	if (!row) {
		throw new Error("no contract");
	}
	return row;
};

const setOf = async (seasonKey: string) => {
	const set = await ChallengeSetModel.findOne({ seasonKey }).lean();
	if (!set) {
		throw new Error(`no set ${seasonKey}`);
	}
	return set;
};

const tasksOf = (contractId: mongoose.Types.ObjectId) =>
	ContractTaskModel.find({ contractId, runId: null }).sort({ _id: 1 }).lean();

describe("an ordinary pack", () => {
	test("gets one contract with up to three of its goals, sized for a job", async () => {
		const winter = await pack("Snow Patrol");
		await challenge(winter._id, "kill", 1500);
		await challenge(winter._id, "kill", 20);
		await challenge(winter._id, "kill_skeleton", 5);
		await challenge(winter._id, "play_time", 60);
		await challenge(winter._id, "assist", 10);
		await challenge(winter._id, "damage", 5000);

		const first = await sync();
		expect(first.created).toEqual(["Snow Patrol"]);
		const contract = await contractOf(winter._id);
		expect(contract).toMatchObject({
			enabled: true,
			name: "Snow Patrol",
			origin: "campaign",
		});
		expect(
			await GameContractMetaModel.findOne({ contractId: contract._id }).lean()
		).toMatchObject({ author: "Winter Brawl", category: "job", level: 2 });
		const tasks = await tasksOf(contract._id);
		// One goal of each kind, and none that needs Halloween.
		expect(tasks.map((t) => String(t.lawModuleId))).toEqual(
			["kill", "play_time", "assist"].map((code) => String(modules.get(code)))
		);
		expect(tasks[0]?.goal).toBe(300);
		const pay = await GameContractRewardModel.find({
			contractId: contract._id,
		}).lean();
		expect(pay.map((r) => r.quantity).sort((a, b) => a - b)).toEqual([5, 2500]);

		const second = await sync();
		expect(second.created).toEqual([]);
		expect(second.liveIds.map(String)).toEqual([String(contract._id)]);
		expect(await ContractModel.countDocuments({})).toBe(1);
	});

	test("two packs with one name are told apart", async () => {
		for (const name of ["Week 1", "Week 1"]) {
			// biome-ignore lint/performance/noAwaitInLoops: two rows
			await challenge((await pack(name))._id, "kill", 20);
		}
		expect((await sync()).created).toHaveLength(2);
		const names = (await ContractModel.find({}).lean()).map((c) => c.name);
		expect(names.sort()).toEqual(["Week 1", "Week 1 (Winter Brawl)"]);
	});

	test("coded, player-made, later, ended and battle pass packs get none", async () => {
		const out = await Promise.all([
			pack("Coded", { code: "SECRET" }),
			pack("By a player", { authorSteamId: "76561198000000001" }),
			pack("Later", { unlockAt: new Date(NOW.getTime() + DAY) }),
			pack("Over", { expiresAt: new Date(NOW.getTime() - DAY) }),
			pack("Battle Pass Week 1"),
			pack("Off", { enabled: false }),
		]);
		await Promise.all(out.map((set) => challenge(set._id, "kill", 20)));
		// Its challenges are jobs of their own already.
		const theme = await pack("Old theme");
		const row = await challenge(theme._id, "kill", 20);
		await ContractModel.create({
			name: "Theme job",
			origin: "theme",
			sourceChallengeId: row._id,
		});
		expect((await sync()).created).toEqual([]);
	});

	test("one with no goal for a server of today is left out", async () => {
		const orange = await pack("Orange");
		await challenge(orange._id, "kill", 20, { map: "*orange*" });
		const out = await sync();
		expect(out).toMatchObject({ created: [], skipped: ["Orange"] });
	});

	test("the contract goes and comes with the pack; staff's off stays off", async () => {
		const set = await pack("Snow Patrol");
		await challenge(set._id, "kill", 20);
		await sync();
		const switchPack = (enabled: boolean) =>
			ChallengeSetModel.updateOne({ _id: set._id }, { $set: { enabled } });

		await switchPack(false);
		expect(await sync()).toMatchObject({
			liveIds: [],
			parked: ["Snow Patrol"],
		});
		expect(await contractOf(set._id)).toMatchObject({
			enabled: false,
			parkedAt: NOW,
		});
		await switchPack(true);
		expect((await sync()).unparked).toEqual(["Snow Patrol"]);
		const back = await contractOf(set._id);
		expect(back).toMatchObject({ enabled: true, parkedAt: null });

		await ContractModel.updateOne(
			{ _id: back._id },
			{ $set: { enabled: false } }
		);
		expect(await sync()).toMatchObject({
			created: [],
			liveIds: [],
			unparked: [],
		});
		expect((await contractOf(set._id)).enabled).toBe(false);
	});
});

describe("Machine Attacks and 30 Waves", () => {
	test("each mission has one with its own goals; Hard packs and milestones none", async () => {
		await ensureMvmPacks(NOW, everything);
		const out = await sync();
		const missions = MVM_SETS.filter(
			(s) => !s.key.endsWith("-hard") && s.key !== "wave30-milestones"
		);
		expect(out.created).toHaveLength(missions.length);
		expect(out.skipped).toEqual([]);

		const episode = await contractOf((await setOf("ma-ep1"))._id);
		expect(episode.name).toBe("Ep 1: Machine Attacks");
		const steps = await tasksOf(episode._id);
		expect(
			steps.map((t) => (t.data as { stepKey?: string }).stepKey).sort()
		).toEqual(["ma/ep1/finish", "ma/ep1/giant_boss", "ma/ep1/sewer_route"]);
		expect(steps.map((t) => t.goal)).toEqual([1, 1, 1]);

		const hard = await setOf("ma-ep1-hard");
		expect(await ContractModel.exists({ campaignSetId: hard._id })).toBeNull();
		const wave = missions.find((s) => s.key.startsWith("wave30-"));
		const waves = await contractOf((await setOf(wave?.key ?? ""))._id);
		expect(await tasksOf(waves._id)).toHaveLength(1);
	});

	test("an episode out of play has none on the board", async () => {
		await ensureMvmPacks(NOW, everything);
		expect((await sync(nothing)).created).toEqual([]);
		const { created } = await sync();
		const gone = await sync(nothing);
		expect(gone.liveIds).toEqual([]);
		expect(gone.parked).toHaveLength(created.length);
		expect((await sync()).unparked).toHaveLength(created.length);
	});
});

describe("goalInPlay", () => {
	const map = (pattern: string): LawFilter => ({
		maps: { any: [{ caseSensitive: false, match: "contains", pattern }] },
		v: 1,
	});

	test("a map rule needs a server that plays the map", () => {
		expect(goalInPlay(map("bigrock"), "kill", [MVM_SERVER])).toBe(true);
		expect(goalInPlay(map("orange"), "kill", [MVM_SERVER])).toBe(false);
	});

	test("a mode rule needs a server known to play the mode", () => {
		const mode: LawFilter = { gamemodes: { any: ["Hightower"] }, v: 1 };
		const unknown: LiveServer = { maps: ["plr_hightower"], tags: ["nothing"] };
		expect(goalInPlay(mode, "kill", [unknown])).toBe(false);
		expect(goalInPlay({ v: 1 }, "kill", [unknown])).toBe(true);
		expect(goalInPlay({ v: 1 }, "kill", [])).toBe(false);
	});
});
