// One-off for titantf/titan#812: stored giant-robot rules move from robot
// names ("name contains Giant / Super / Major / Colonel / Titan") to
// `target.giant`, which the plugins check with TF2's miniboss flag or the
// robot's size (include/titan/giant.inc, plugin release plugins-v3.1.0.210).
// Giant tasks paused on 17 Dec (#776 wrote `gamemodes.any: ["paused"]`, as the
// plugin then could not check robot names) get their whole rule back, read
// again from their legacy columns like the imports do. Paused tasks whose rule
// is not a giant rule (Sentry Busters, a boss by its exact name) stay paused.
// Run by src/scripts/giant-filters.ts.
import {
	ChallengeModel,
	CommunityChallengeModel,
	ContractModel,
	ContractTaskModel,
	GameCommunityLawModel,
	GameMissionDefModel,
	mongoose,
	QuestModel,
} from "@hype/db";
import {
	giantFilterByFlag,
	type LawFilter,
	LawFilterSchema,
	readLegacyLaw,
} from "@hype/game-contract";

import type { ObjectId } from "../core/types";
import { questLaw } from "../quests-law/import";

/** The game mode the 17 Dec pause (#776) wrote: no server plays it. */
export const PAUSED_GAMEMODE = "paused";
/** Each filter this changes, as it was before (one copy per document). */
export const GIANT_FILTER_BACKUPS = "giant_filter_backups_812";

/**
 * Why a row is left alone: `giant` is already `target.giant`; `other` has no
 * giant-name rule; `paused` is paused and its rule is not a giant rule (or
 * can't be read); `unreadable` fails the filter schema.
 */
export type GiantKeepReason = "giant" | "other" | "paused" | "unreadable";

export type GiantFilterPlan =
	| { action: "rewrite" | "unpause"; filter: LawFilter }
	| { action: "keep"; why: GiantKeepReason };

type Extra = Record<string, unknown>;

interface Row {
	_id: ObjectId;
	challengeId?: ObjectId;
	data?: Extra;
	description?: string;
	filter?: unknown;
	legacyExtra?: Extra;
	legacyId?: number | string;
	map?: unknown;
	name?: string;
	parameters?: unknown;
	[key: string]: unknown;
}

const isObject = (value: unknown): value is Extra =>
	typeof value === "object" && value !== null && !Array.isArray(value);

const str = (value: unknown): string =>
	value === null || value === undefined ? "" : String(value).trim();

/** Paused on 17 Dec (#776): counts nothing until its rule is put back. */
export function isPausedFilter(stored: unknown): boolean {
	const gamemodes = isObject(stored) ? stored.gamemodes : undefined;
	const any = isObject(gamemodes) ? gamemodes.any : undefined;
	return Array.isArray(any) && any.includes(PAUSED_GAMEMODE);
}

/**
 * What to do with one stored filter. `source` is the task's rule read again
 * from its legacy columns (only needed when the filter is paused).
 */
export function planGiantFilter(
	stored: unknown,
	source: LawFilter | null
): GiantFilterPlan {
	if (isPausedFilter(stored)) {
		const filter = source ? giantFilterByFlag(source) : null;
		if (
			filter?.target?.giant === true &&
			LawFilterSchema.safeParse(filter).success
		) {
			return { action: "unpause", filter };
		}
		return { action: "keep", why: "paused" };
	}
	if (!LawFilterSchema.safeParse(stored).success) {
		return { action: "keep", why: "unreadable" };
	}
	// The stored object itself, not the parsed copy: only the target changes.
	const current = stored as LawFilter;
	const filter = giantFilterByFlag(current);
	if (filter === current) {
		return { action: "keep", why: current.target?.giant ? "giant" : "other" };
	}
	if (!LawFilterSchema.safeParse(filter).success) {
		return { action: "keep", why: "unreadable" };
	}
	return { action: "rewrite", filter };
}

function readRule(
	parameters: unknown,
	map: unknown,
	gamemode: unknown
): LawFilter | null {
	const read = readLegacyLaw(str(parameters), str(map), str(gamemode));
	return read.ok ? read.filter : null;
}

interface Store {
	coll: string;
	collection: () => (typeof ChallengeModel)["collection"];
	/** The rule from the legacy columns, read as the imports read it. */
	source: (row: Row) => LawFilter | null | Promise<LawFilter | null>;
	/** Bump `updatedAt` (challenges keep theirs, as in the 17 Dec fix). */
	stamp: boolean;
}

const STORES: readonly Store[] = [
	{
		coll: "challenges",
		collection: () => ChallengeModel.collection,
		source: (row) => {
			const mode = row.legacyExtra?.challenge_module_gamemode;
			return readRule(row.parameters, row.map, mode);
		},
		stamp: false,
	},
	{
		coll: "contract_tasks",
		collection: () => ContractTaskModel.collection,
		source: (row) => {
			const data = row.data ?? {};
			const x = row.legacyExtra ?? {};
			return readRule(
				data.parameters ?? x.law_parameters,
				data.map ?? x.law_map,
				data.gamemode ?? x.law_gamemode
			);
		},
		stamp: true,
	},
	{
		coll: "game_community_laws",
		collection: () => GameCommunityLawModel.collection,
		source: async (row) => {
			const cc = await CommunityChallengeModel.collection.findOne<Row>(
				{ _id: row.challengeId },
				{ projection: { legacyExtra: 1 } }
			);
			const x = cc?.legacyExtra;
			if (!x) {
				return null;
			}
			return readRule(
				x.challenge_module_parameters,
				x.challenge_module_map,
				x.challenge_module_gamemode
			);
		},
		stamp: true,
	},
	{
		coll: "quests",
		collection: () => QuestModel.collection,
		source: (row) => {
			const law = questLaw(row.legacyExtra ?? {}, Number(row.legacyId ?? 0));
			if (law.noRule) {
				return null;
			}
			return readRule(law.parameters, law.map, law.gamemode);
		},
		stamp: true,
	},
	{
		coll: "contracts",
		collection: () => ContractModel.collection,
		source: () => null,
		stamp: true,
	},
	{
		coll: "game_mission_defs",
		collection: () => GameMissionDefModel.collection,
		source: () => null,
		stamp: true,
	},
];

const PROJECTION = {
	challengeId: 1,
	data: 1,
	description: 1,
	filter: 1,
	legacyExtra: 1,
	legacyId: 1,
	map: 1,
	name: 1,
	parameters: 1,
};

export interface GiantFilterCounts {
	giant: number;
	other: number;
	paused: number;
	rewrite: number;
	scanned: number;
	unpause: number;
	unreadable: number;
}

export interface GiantFilterReport {
	/** Writes skipped because the filter changed after it was read. */
	changedMeanwhile: number;
	counts: Record<string, GiantFilterCounts>;
	/** Paused rows left paused: `collection id title`. */
	stillPaused: string[];
	/** Rows unpaused (to unpause, on a dry run): `collection id title`. */
	unpaused: string[];
	/** Documents written (0 on a dry run). */
	written: number;
}

const zero = (): GiantFilterCounts => ({
	giant: 0,
	other: 0,
	paused: 0,
	rewrite: 0,
	scanned: 0,
	unpause: 0,
	unreadable: 0,
});

/** Backs up and writes one change; false when the row changed meanwhile. */
async function writeRow(
	store: Store,
	row: Row,
	filter: LawFilter
): Promise<boolean> {
	const backups = mongoose.connection.collection(GIANT_FILTER_BACKUPS);
	await backups.updateOne(
		{ coll: store.coll, docId: row._id },
		{ $setOnInsert: { at: new Date(), filter: row.filter } },
		{ upsert: true }
	);
	const set = store.stamp ? { filter, updatedAt: new Date() } : { filter };
	const collection = store.collection();
	const res = await collection.updateOne(
		{ _id: row._id, filter: row.filter },
		{ $set: set }
	);
	return res.modifiedCount === 1;
}

async function migrateRow(
	store: Store,
	row: Row,
	report: GiantFilterReport,
	apply: boolean
): Promise<void> {
	const counts = report.counts[store.coll] ?? zero();
	report.counts[store.coll] = counts;
	counts.scanned += 1;
	const source = isPausedFilter(row.filter) ? await store.source(row) : null;
	const plan = planGiantFilter(row.filter, source);
	const title = row.name ?? row.description ?? "";
	const label = `${store.coll} ${String(row._id)} ${title}`;
	if (plan.action === "keep") {
		counts[plan.why] += 1;
		if (plan.why === "paused") {
			report.stillPaused.push(label);
		}
		return;
	}
	counts[plan.action] += 1;
	if (plan.action === "unpause") {
		report.unpaused.push(label);
	}
	if (!apply) {
		return;
	}
	if (await writeRow(store, row, plan.filter)) {
		report.written += 1;
	} else {
		report.changedMeanwhile += 1;
	}
}

/** Dry run unless `apply`. Safe to run again: a second run changes nothing. */
export async function migrateGiantFilters(
	apply: boolean
): Promise<GiantFilterReport> {
	const report: GiantFilterReport = {
		changedMeanwhile: 0,
		counts: {},
		stillPaused: [],
		unpaused: [],
		written: 0,
	};
	for (const store of STORES) {
		report.counts[store.coll] = zero();
		const collection = store.collection();
		const cursor = collection.find<Row>(
			{ filter: { $type: "object" } },
			{ projection: PROJECTION }
		);
		// biome-ignore lint/performance/noAwaitInLoops: six small collections, one at a time
		const rows = await cursor.toArray();
		for (const row of rows) {
			// biome-ignore lint/performance/noAwaitInLoops: a one-off, one row at a time
			await migrateRow(store, row, report, apply);
		}
	}
	return report;
}
