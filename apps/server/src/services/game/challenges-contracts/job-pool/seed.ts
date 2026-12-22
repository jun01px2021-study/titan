// Writes the job pool and the guild contracts (./index.ts) once per database
// (#853). A contract that already has a job's name is left as staff left it; a
// job whose goal code is missing from this database is skipped and reported,
// and the next run tries it again. Afterwards staff own every job: they edit
// it or switch it off in the admin console and the seed never writes it again.
import { ContractModel, LawModuleModel, mongoose } from "@hype/db";

import { taskFilter } from "../../../progression/contract-templates";
import { GUILD_JOBS, POOL_JOBS } from "./index";
import { JOB_LEVELS, type JobSeed } from "./seed-kit";
import { type JobTask, rewardItemIds, writeJob } from "./write-job";

type Id = mongoose.Types.ObjectId;

/** `data_migrations` marker of the pool seed. */
export const JOB_POOL_MIGRATION_ID = "job-pool-853";

export interface JobPoolReport {
	created: string[];
	existing: string[];
	/** Name and what this database lacks for it. */
	skipped: { missing: string[]; name: string }[];
}

interface Marker {
	_id: string;
	at: Date;
	changed: number;
}

const markers = () => mongoose.connection.collection<Marker>("data_migrations");

const tasksOf = (seed: JobSeed, modules: ReadonlyMap<string, Id>): JobTask[] =>
	seed.tasks.map((t) => {
		const lawModuleId = modules.get(t.module) as Id;
		const text = {
			description: t.description,
			gamemode: "",
			goal: t.goal,
			map: t.map ?? "",
			parameters: t.parameters ?? "",
		};
		return {
			...text,
			filter: taskFilter({ ...text, lawModuleId: String(lawModuleId) }),
			lawModuleId,
		};
	});

/** Writes every job of `seeds` that no contract is named after yet. */
export async function seedJobs(
	seeds: readonly JobSeed[],
	origin: "guild" | "pool"
): Promise<JobPoolReport> {
	const [items, modules, named] = await Promise.all([
		rewardItemIds(),
		LawModuleModel.find(
			{ code: { $in: seeds.flatMap((s) => s.tasks.map((t) => t.module)) } },
			{ code: 1 }
		).lean(),
		ContractModel.find(
			{ name: { $in: seeds.map((s) => s.name) } },
			{ name: 1 }
		).lean(),
	]);
	const moduleIds = new Map(modules.map((m) => [String(m.code), m._id as Id]));
	const taken = new Set(named.map((c) => c.name));
	const report: JobPoolReport = { created: [], existing: [], skipped: [] };
	for (const seed of seeds) {
		if (taken.has(seed.name)) {
			report.existing.push(seed.name);
			continue;
		}
		const missing = [...new Set(seed.tasks.map((t) => t.module))]
			.filter((code) => !moduleIds.has(code))
			.map((code) => `LAW module "${code}"`);
		if (!items) {
			missing.push("reward item");
		}
		if (!items || missing.length > 0) {
			report.skipped.push({ missing, name: seed.name });
			continue;
		}
		const { credits, timeLimitSeconds, xp } = JOB_LEVELS[seed.level];
		// biome-ignore lint/performance/noAwaitInLoops: one short transaction per job
		await writeJob(
			{
				description: seed.description,
				level: seed.level,
				name: seed.name,
				origin,
				rewards: { credits, xp },
				tasks: tasksOf(seed, moduleIds),
				timeLimitSeconds,
			},
			items
		);
		report.created.push(seed.name);
	}
	return report;
}

/** The pool and guild jobs, once per database. Null: the marker says done. */
export async function seedJobPoolOnce(): Promise<JobPoolReport | null> {
	if (await markers().findOne({ _id: JOB_POOL_MIGRATION_ID })) {
		return null;
	}
	const pool = await seedJobs(POOL_JOBS, "pool");
	const guild = await seedJobs(GUILD_JOBS, "guild");
	const report: JobPoolReport = {
		created: [...pool.created, ...guild.created],
		existing: [...pool.existing, ...guild.existing],
		skipped: [...pool.skipped, ...guild.skipped],
	};
	if (report.skipped.length === 0) {
		await markers().updateOne(
			{ _id: JOB_POOL_MIGRATION_ID },
			{ $setOnInsert: { at: new Date(), changed: report.created.length } },
			{ upsert: true }
		);
	}
	return report;
}
