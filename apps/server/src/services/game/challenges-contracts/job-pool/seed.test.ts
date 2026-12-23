// The job pool seed (#853): written once, every rule readable, a day's worth of
// jobs on the board at once, and staff edits left alone.
import {
	afterAll,
	beforeAll,
	beforeEach,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import {
	ContractModel,
	ContractOfferModel,
	ContractTaskModel,
	GameContractMetaModel,
	GameContractRewardModel,
	LawModuleModel,
	mongoose,
	StoreItemModel,
} from "@hype/db";
import { isUnreadableFilter, type LawFilter } from "@hype/game-contract";

import { seedJobPoolJob } from "../../../../jobs/pkg-job-pool";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../../../testing/db";
import { TURNS_PER_DAY } from "../../../progression/contract-rotation";
import { ARCADE_SIDE_CONTRACTS } from "../arcade-contracts-data";
import { RANK_CONTRACTS } from "../rank-contracts-data";
import { SIDE_CONTRACTS } from "../side-contracts-data";
import { CAMPAIGN_IDEA_JOBS } from "./campaign-ideas-jobs";
import { CLASS_REUNION_MIGRATION_ID } from "./class-reunion";
import { GUILD_JOBS, POOL_JOBS } from "./index";
import { NEW_MACHINE_ATTACKS_JOBS } from "./machine-attacks-jobs";
import { JOB_POOL_MIGRATION_ID } from "./seed";
import { SPECIAL_ROBOT_JOBS } from "./special-robot-jobs";

setDefaultTimeout(120_000);

beforeAll(async () => {
	await mongoose.connect(SERVER_TEST_DB_URL);
	await resetTestDatabase();
});

beforeEach(async () => {
	await clearTestDatabase();
});

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

const ALL = [...POOL_JOBS, ...GUILD_JOBS];

const run = async () =>
	(await seedJobPoolJob.run({
		alert: () => Promise.resolve(),
		log: () => undefined,
		name: "seed-job-pool",
		signal: new AbortController().signal,
		startedAt: new Date(),
		trigger: "manual",
	})) as {
		created?: number;
		done: boolean;
		skipped?: unknown[];
		stocked: number;
	};

const needs = async (skip?: string) => {
	await StoreItemModel.insertMany([
		{ legacyId: 2301, name: "Credits", quality: "Mythic", type: "Display" },
		{ legacyId: 2302, name: "XP", quality: "Mythic", type: "Display" },
	]);
	const codes = [
		...new Set(ALL.flatMap((job) => job.tasks.map((t) => t.module))),
	].filter((code) => code !== skip);
	await LawModuleModel.insertMany(codes.map((code) => ({ code })));
};

test("no job shares its name with a contract the board already has", () => {
	const names = new Set(
		[...SIDE_CONTRACTS, ...ARCADE_SIDE_CONTRACTS, ...RANK_CONTRACTS].map(
			(c) => c.name
		)
	);
	expect(ALL.filter((job) => names.has(job.name))).toEqual([]);
});

test("writes every job once and shows a day's worth", async () => {
	await needs();
	const first = await run();
	expect(first).toMatchObject({ created: ALL.length, done: true, skipped: [] });

	expect(await ContractModel.countDocuments({ origin: "pool" })).toBe(
		POOL_JOBS.length
	);
	const guild = await ContractModel.find({ origin: "guild" }).lean();
	expect(guild).toHaveLength(GUILD_JOBS.length);
	expect(await GameContractMetaModel.countDocuments({})).toBe(ALL.length);
	expect(await GameContractRewardModel.countDocuments({})).toBe(ALL.length * 2);

	// Every rule was read in full: an unreadable one never counts (#776).
	const tasks = await ContractTaskModel.find({ runId: null }).lean();
	expect(tasks).toHaveLength(ALL.reduce((n, job) => n + job.tasks.length, 0));
	for (const t of tasks) {
		expect(t.filter, t.description).toBeTruthy();
		expect(isUnreadableFilter(t.filter as LawFilter), t.description).toBe(
			false
		);
	}

	const offered = await ContractOfferModel.distinct("contractId");
	expect(offered).toHaveLength(TURNS_PER_DAY.job);
	const guildIds = new Set(guild.map((c) => String(c._id)));
	expect(offered.some((id) => guildIds.has(String(id)))).toBe(false);

	expect(await run()).toEqual({ done: true, stocked: 0 });
	expect(await ContractModel.countDocuments({})).toBe(ALL.length);
});

test("waits for a missing goal code and leaves staff edits alone", async () => {
	await needs("heal");
	const [taken] = POOL_JOBS;
	await ContractModel.create({ enabled: false, name: taken?.name });
	const first = await run();
	expect(first.done).toBe(false);
	expect(first.skipped?.length).toBeGreaterThan(0);

	await LawModuleModel.create({ code: "heal" });
	expect((await run()).done).toBe(true);
	expect(await ContractModel.countDocuments({})).toBe(ALL.length);
	const mine = await ContractModel.find({ name: taken?.name }).lean();
	expect(mine.map((c) => c.enabled)).toEqual([false]);
});

test("a pool written before #1482 gets the jobs added since, once", async () => {
	const since1482 =
		NEW_MACHINE_ATTACKS_JOBS.length +
		SPECIAL_ROBOT_JOBS.length +
		CAMPAIGN_IDEA_JOBS.length;
	await needs();
	await mongoose.connection
		.collection<{ _id: string }>("data_migrations")
		.insertOne({ _id: JOB_POOL_MIGRATION_ID });
	expect(await run()).toMatchObject({
		created: since1482,
		done: true,
		skipped: [],
	});
	// Staff delete one: it stays gone.
	await ContractModel.deleteOne({ name: NEW_MACHINE_ATTACKS_JOBS[0]?.name });
	expect(await run()).toEqual({ done: true, stocked: 0 });
	expect(await ContractModel.countDocuments({})).toBe(since1482 - 1);
});

test("a pool written before #1715 gets the jobs added since, once", async () => {
	await needs();
	await mongoose.connection
		.collection<{ _id: string }>("data_migrations")
		.insertMany([{ _id: JOB_POOL_MIGRATION_ID }, { _id: "job-pool-1482" }]);
	expect(await run()).toMatchObject({
		created: SPECIAL_ROBOT_JOBS.length + CAMPAIGN_IDEA_JOBS.length,
		done: true,
		skipped: [],
	});
	expect(await run()).toEqual({ done: true, stocked: 0 });
	expect(await ContractModel.countDocuments({ origin: "pool" })).toBe(
		SPECIAL_ROBOT_JOBS.length + CAMPAIGN_IDEA_JOBS.length
	);
});

test("a pool written before #1627 gets the jobs from campaign ideas, once", async () => {
	await needs();
	await mongoose.connection
		.collection<{ _id: string }>("data_migrations")
		.insertMany([
			{ _id: JOB_POOL_MIGRATION_ID },
			{ _id: "job-pool-1482" },
			{ _id: "job-pool-1715" },
		]);
	expect(await run()).toMatchObject({
		created: CAMPAIGN_IDEA_JOBS.length,
		done: true,
		skipped: [],
	});
	expect(await run()).toEqual({ done: true, stocked: 0 });
	const jobs = await ContractModel.find({ origin: "pool" }).lean();
	expect(jobs.map((job) => job.name).sort()).toEqual(
		CAMPAIGN_IDEA_JOBS.map((job) => job.name).sort()
	);
	// One goal each: a job, not a pack.
	expect(await ContractTaskModel.countDocuments({ runId: null })).toBe(
		CAMPAIGN_IDEA_JOBS.length
	);
});

test("Class Reunion in the database gets its bigger goals once; staff edits and taken runs stay", async () => {
	await needs();
	await run();
	const contract = await ContractModel.findOne({
		name: "Class Reunion",
	}).lean();
	const contractId = contract?._id;
	const goals = async () =>
		(await ContractTaskModel.find({ contractId, runId: null }).lean())
			.map((t) => `${t.goal}: ${t.description}`)
			.sort();
	const now = await goals();
	expect(now).toHaveLength(5);
	expect(now.filter((goal) => !goal.startsWith("75: Get 75 "))).toEqual([]);

	// As the first seed wrote it, with one goal staff changed and one taken run.
	for (const cls of ["Scout", "Soldier", "Pyro", "Demoman", "Heavy"]) {
		// biome-ignore lint/performance/noAwaitInLoops: five small writes, in order
		await ContractTaskModel.updateOne(
			{ contractId, description: `Get 75 kills as ${cls}`, runId: null },
			{
				$set: {
					description: `Get 60 kills as ${cls}`,
					goal: cls === "Pyro" ? 40 : 60,
				},
			}
		);
	}
	const runId = new mongoose.Types.ObjectId();
	await ContractTaskModel.create({
		contractId,
		description: "Get 60 kills as Heavy",
		goal: 60,
		runId,
	});
	await mongoose.connection
		.collection<{ _id: string }>("data_migrations")
		.deleteOne({ _id: CLASS_REUNION_MIGRATION_ID });

	await run();
	const raised = [
		"40: Get 60 kills as Pyro",
		"75: Get 75 kills as Demoman",
		"75: Get 75 kills as Heavy",
		"75: Get 75 kills as Scout",
		"75: Get 75 kills as Soldier",
	];
	expect(await goals()).toEqual(raised);
	expect((await ContractTaskModel.findOne({ runId }).lean())?.goal).toBe(60);

	// Only once: a goal staff set back to 60 later stays.
	await ContractTaskModel.updateOne(
		{ contractId, description: "Get 75 kills as Scout", runId: null },
		{ $set: { description: "Get 60 kills as Scout", goal: 60 } }
	);
	await run();
	expect(await goals()).toContain("60: Get 60 kills as Scout");
});
