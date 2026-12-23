// Every campaign pack in play has its own contract on the Market (#1627): one
// contract per pack (`Contract.campaignSetId`, unique), with the pack's name
// and picture on its card, normal job pay, and no turns to wait for
// (../progression/contract-rotation.ts). The hourly `campaign-contracts` job
// writes the missing ones.
//
// - A Machine Attacks episode asks for the steps of its ordinary pack, a 30
//   Waves mission for finishing it. The game server reports those goals, and
//   they count for the contract as well as for the campaign
//   (../game/presentation-gamemodes/mvm-contracts.ts). The Hard packs and the
//   30 Waves milestones get none.
// - Any other pack asks for up to three of its own goals, one of each kind,
//   sized for a job (./theme-goals.ts). What a player does counts for both.
//   A pack with no goal a server can count today gets none, and one gets none
//   whose challenges are jobs already (./theme-jobs.ts).
//
// A contract whose pack is off, over or out of play is parked: it leaves the
// board, runs that players hold go on, and it comes back with the pack. Staff
// own the text and the pay, and one they switch off stays off.
import { contractWords } from "@hype/contracts/law-words";
import {
	CampaignModel,
	ChallengeCategoryModel,
	ChallengeModel,
	ChallengeSetModel,
	ContractModel,
	ContractTaskModel,
	GameServerModel,
	LawModuleModel,
	type mongoose,
} from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import type { LawFilter, MvmChallengeMission } from "@hype/game-contract";

import {
	gameFit,
	mapFit,
	serverModes,
} from "../game/challenges-contracts/game-fit";
import { JOB_LEVELS } from "../game/challenges-contracts/job-pool/seed-kit";
import {
	type JobTask,
	rewardItemIds,
	writeJob,
} from "../game/challenges-contracts/job-pool/write-job";
import { filterOf, type LawSource } from "../game/challenges-contracts/law";
import { missionInPlay } from "../servers/map-pools/episodes";
import { loadRotations } from "../servers/rotations";
import { LISTED_SERVERS } from "../servers/servers-live";
import { MVM_STEP } from "./mode-modules";
import { MVM_SETS } from "./mvm-packs";
import { holidayOf, planThemeJob, whyNotAJob } from "./theme-goals";
import { type ChallengeRow, challengeFilter, eventPacks } from "./theme-jobs";
import { isBattlePassPack } from "./unlock-past";

type Id = mongoose.Types.ObjectId;

/** Goals of an ordinary pack its contract asks for at most. */
const MAX_TASKS = 3;
/** Stars and pay of an episode or mission: an evening of play. */
const MISSION_LEVEL = 2;

/** What a listed server plays: its tags, and its rotation. */
export interface LiveServer {
	maps: readonly string[];
	tags: readonly string[];
}

export interface CampaignContractsReport {
	/** Packs that got their contract now. */
	created: string[];
	/** Contracts on the board now. */
	liveIds: Id[];
	/** Taken off the board: the pack is off, over or out of play. */
	parked: string[];
	/** Packs with nothing a contract can ask for. */
	skipped: string[];
	unparked: string[];
}

interface Pack {
	_id: Id;
	category: string;
	name: string;
	seasonKey: string;
}

type StepRow = ChallengeRow & { stepKey?: string | null };

interface Plan {
	level: keyof typeof JOB_LEVELS;
	tasks: JobTask[];
}

/** The mission of each pack that gets a contract, by `ChallengeSet.seasonKey`. */
const MISSIONS = new Map<string, MvmChallengeMission>(
	MVM_SETS.filter(
		(set) => !set.key.endsWith("-hard") && set.key !== "wave30-milestones"
	).map((set) => [set.key, set.mission])
);
const MISSION_KEYS = new Set(MVM_SETS.map((set) => set.key));
const MISSION_CATEGORIES = new Set(MVM_SETS.map((set) => set.category));

/** Titan's own public packs that are open now. */
async function openPacks(now: Date): Promise<Pack[]> {
	const [sets, categories, campaigns] = await Promise.all([
		ChallengeSetModel.find(
			{
				$and: [
					{ $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] },
					{ $or: [{ unlockAt: null }, { unlockAt: { $lte: now } }] },
				],
				_id: { $nin: eventPacks() },
				authorId: null,
				authorSteamId: { $in: [null, "", "0"] },
				code: { $in: [null, ""] },
				enabled: true,
				eventId: null,
			},
			{ categoryId: 1, name: 1, seasonKey: 1 }
		)
			.sort({ _id: 1 })
			.lean(),
		ChallengeCategoryModel.find({}, { name: 1 }).lean(),
		CampaignModel.find({}, { name: 1 }).lean(),
	]);
	const names = new Map(categories.map((c) => [String(c._id), c.name ?? ""]));
	const passes = campaigns.map((c) => c.name ?? "");
	return sets
		.map((set) => ({
			_id: set._id,
			category: names.get(String(set.categoryId)) ?? "",
			name: (set.name ?? "").trim(),
			seasonKey: set.seasonKey ?? "",
		}))
		.filter((pack) => {
			if (MISSION_KEYS.has(pack.seasonKey)) {
				return MISSIONS.has(pack.seasonKey);
			}
			// The old packs of a mission category repeat what the new ones ask.
			return !(
				MISSION_CATEGORIES.has(pack.category) ||
				isBattlePassPack(pack.name, pack.category, passes)
			);
		});
}

/** The listed servers with their tags and rotations. */
async function liveServers(): Promise<LiveServer[]> {
	const [servers, rotations] = await Promise.all([
		GameServerModel.find(LISTED_SERVERS, { tags: 1 }).lean(),
		loadRotations(),
	]);
	return servers.map((server) => ({
		maps: (rotations.get(String(server._id))?.groups ?? []).flatMap(
			(group) => group.maps
		),
		tags: server.tags ?? [],
	}));
}

/** Can a goal be done on one of the servers: its mode, and a map it plays. */
export function goalInPlay(
	filter: LawFilter,
	code: string,
	servers: readonly LiveServer[]
): boolean {
	const asksMode = (filter.gamemodes?.any ?? []).length > 0;
	const asksMap = (filter.maps?.any ?? []).length > 0;
	return servers.some((server) => {
		const modes = serverModes(server.tags);
		// A server whose tags name no mode only counts goals that ask for none.
		if (modes.length === 0 && asksMode) {
			return false;
		}
		return (
			gameFit(filter, code, modes) !== "elsewhere" &&
			(!asksMap || server.maps.some((map) => mapFit(filter, map) === true))
		);
	});
}

/** The tasks of an episode or mission: its steps, or only finishing it. */
function missionPlan(pack: Pack, rows: readonly StepRow[]): Plan | null {
	const steps = pack.seasonKey.startsWith("wave30-")
		? rows.filter((row) => row.stepKey?.endsWith("/finish"))
		: rows;
	const tasks = steps.flatMap((row): JobTask[] =>
		row.stepKey && row.lawModuleId
			? [
					{
						description: (row.description || row.name).trim(),
						filter: challengeFilter(row),
						gamemode: "",
						goal: 1,
						lawModuleId: row.lawModuleId,
						map: "",
						parameters: "",
						stepKey: row.stepKey,
					},
				]
			: []
	);
	return tasks.length > 0 ? { level: MISSION_LEVEL, tasks } : null;
}

/** The challenge's rule, or null when its old text cannot be read. */
function readFilter(row: StepRow): LawFilter | null {
	try {
		return challengeFilter(row);
	} catch {
		return null;
	}
}

/** Up to three goals of an ordinary pack, one of each kind, sized for a job. */
function packPlan(
	rows: readonly StepRow[],
	codes: ReadonlyMap<string, string>,
	servers: readonly LiveServer[]
): Plan | null {
	const used = new Set<string>();
	const tasks: JobTask[] = [];
	let level: Plan["level"] = 1;
	for (const row of rows) {
		const code = codes.get(String(row.lawModuleId)) ?? "";
		const filter = readFilter(row);
		if (
			tasks.length === MAX_TASKS ||
			!(filter && row.lawModuleId) ||
			used.has(code) ||
			whyNotAJob(code, filter) !== null ||
			// Pumpkins, souls and skeletons only drop around Halloween.
			holidayOf(code, filter) === "halloween" ||
			!goalInPlay(filter, code, servers)
		) {
			continue;
		}
		used.add(code);
		const plan = planThemeJob({
			code,
			description: row.description ?? "",
			filter,
			name: row.name,
			points: row.points ?? 1,
		});
		level = plan.level > level ? 2 : level;
		tasks.push({
			description: plan.task,
			filter,
			gamemode: (filter.gamemodes?.any ?? []).join(","),
			goal: plan.goal,
			lawModuleId: row.lawModuleId,
			map: row.map ?? "",
			parameters: row.parameters ?? "",
		});
	}
	return tasks.length > 0 ? { level, tasks } : null;
}

/** The pack's name, with its group behind it when a contract has that name. */
async function freeName(pack: Pack): Promise<string> {
	const taken = await ContractModel.exists({ name: pack.name });
	return taken && pack.category ? `${pack.name} (${pack.category})` : pack.name;
}

async function write(
	pack: Pack,
	plan: Plan,
	items: NonNullable<Awaited<ReturnType<typeof rewardItemIds>>>
): Promise<Id | null> {
	const pay = JOB_LEVELS[plan.level];
	try {
		return await writeJob(
			{
				...(pack.category ? { author: contractWords(pack.category) } : {}),
				campaignSetId: pack._id,
				description: `From the campaign "${pack.name}". What you do here counts for the campaign too.`,
				level: plan.level,
				name: await freeName(pack),
				origin: "campaign",
				rewards: { credits: pay.credits, xp: pay.xp },
				tasks: plan.tasks,
				timeLimitSeconds: pay.timeLimitSeconds,
			},
			items
		);
	} catch (error) {
		// Another replica wrote this one first.
		if (isDuplicateKeyError(error)) {
			return null;
		}
		throw error;
	}
}

interface ContractRow {
	_id: Id;
	campaignSetId?: Id | null;
	enabled?: boolean | null;
	name?: string | null;
	parkedAt?: Date | null;
}

/** Whether every task of each contract can be done today, by contract id. */
async function contractsInPlay(
	contracts: readonly ContractRow[],
	servers: readonly LiveServer[]
): Promise<Set<string>> {
	const templates = await ContractTaskModel.find(
		{ contractId: { $in: contracts.map((c) => c._id) }, runId: null },
		{ contractId: 1, data: 1, filter: 1, lawModuleId: 1 }
	).lean();
	const codes = await codesOf(templates.map((t) => t.lawModuleId));
	const out = new Set(templates.map((t) => String(t.contractId)));
	for (const task of templates) {
		const code = codes.get(String(task.lawModuleId)) ?? "";
		const source = { ...(task.data as LawSource | null), filter: task.filter };
		// A mission's own goals go with the mission, which its pack follows.
		if (code !== MVM_STEP && !goalInPlay(filterOf(source), code, servers)) {
			out.delete(String(task.contractId));
		}
	}
	return out;
}

async function codesOf(
	ids: readonly (Id | null | undefined)[]
): Promise<Map<string, string>> {
	const rows = await LawModuleModel.find(
		{ _id: { $in: ids.filter((id): id is Id => Boolean(id)) } },
		{ code: 1 }
	).lean();
	return new Map(rows.map((m) => [String(m._id), String(m.code)]));
}

/** Parks and brings back the contracts there are; adds the live ones. */
async function follow(
	contracts: readonly ContractRow[],
	open: ReadonlySet<string>,
	at: { now: Date; report: CampaignContractsReport; servers: LiveServer[] }
) {
	const { now, report, servers } = at;
	const playable = await contractsInPlay(contracts, servers);
	const off: Id[] = [];
	const on: Id[] = [];
	for (const c of contracts) {
		const live =
			open.has(String(c.campaignSetId)) && playable.has(String(c._id));
		if (!live && c.enabled) {
			off.push(c._id);
			report.parked.push(c.name ?? "");
		} else if (live && !c.enabled && c.parkedAt) {
			on.push(c._id);
			report.unparked.push(c.name ?? "");
		}
		if (live && (c.enabled || c.parkedAt)) {
			report.liveIds.push(c._id);
		}
	}
	await ContractModel.updateMany(
		{ _id: { $in: off }, enabled: true },
		{ $set: { enabled: false, parkedAt: now } }
	);
	await ContractModel.updateMany(
		{ _id: { $in: on }, parkedAt: { $ne: null } },
		{ $set: { enabled: true, parkedAt: null } }
	);
}

/** Steps by pack, without packs whose challenges are jobs of their own. */
async function stepsOf(
	packs: readonly Pack[]
): Promise<Map<string, StepRow[]>> {
	const rows = await ChallengeModel.find({
		setId: { $in: packs.map((p) => p._id) },
	})
		.sort({ _id: 1 })
		.lean<StepRow[]>();
	const jobs = new Set(
		(
			await ContractModel.distinct("sourceChallengeId", {
				sourceChallengeId: { $in: rows.map((r) => r._id) },
			})
		).map(String)
	);
	const taken = new Set(
		rows.filter((r) => jobs.has(String(r._id))).map((r) => String(r.setId))
	);
	const out = new Map<string, StepRow[]>();
	for (const row of rows) {
		const key = String(row.setId);
		if (!taken.has(key)) {
			out.set(key, [...(out.get(key) ?? []), row]);
		}
	}
	return out;
}

/**
 * Writes the contract of every pack in play that has none, and parks or brings
 * back the others with their pack. Safe to run at any time and from two
 * servers at once.
 */
export async function syncCampaignContracts(
	now = new Date(),
	options: {
		inPlay?: (mission: MvmChallengeMission) => boolean;
		servers?: LiveServer[];
	} = {}
): Promise<CampaignContractsReport> {
	const report: CampaignContractsReport = {
		created: [],
		liveIds: [],
		parked: [],
		skipped: [],
		unparked: [],
	};
	const inPlay = options.inPlay ?? missionInPlay;
	const servers = options.servers ?? (await liveServers());
	const packs = (await openPacks(now)).filter((pack) => {
		const mission = MISSIONS.get(pack.seasonKey);
		return !mission || inPlay(mission);
	});
	const contracts = await ContractModel.find(
		{ campaignSetId: { $type: "objectId" }, origin: "campaign" },
		{ campaignSetId: 1, enabled: 1, name: 1, parkedAt: 1 }
	).lean<ContractRow[]>();
	await follow(contracts, new Set(packs.map((p) => String(p._id))), {
		now,
		report,
		servers,
	});

	const have = new Set(contracts.map((c) => String(c.campaignSetId)));
	const missing = packs.filter((pack) => !have.has(String(pack._id)));
	const items = missing.length > 0 ? await rewardItemIds() : null;
	if (!items) {
		return report;
	}
	const steps = await stepsOf(missing);
	const codes = await codesOf(
		[...steps.values()].flat().map((s) => s.lawModuleId)
	);
	for (const pack of missing) {
		const rows = steps.get(String(pack._id)) ?? [];
		const plan = MISSIONS.has(pack.seasonKey)
			? missionPlan(pack, rows)
			: packPlan(rows, codes, servers);
		if (!plan) {
			report.skipped.push(pack.name);
			continue;
		}
		// biome-ignore lint/performance/noAwaitInLoops: names are checked one after the other
		const id = await write(pack, plan, items);
		if (id) {
			report.created.push(pack.name);
			report.liveIds.push(id);
		}
	}
	return report;
}
