// One-off, idempotent backfill of the quest catalogue after the legacy MySQL →
// MongoDB migration (docs/game/ARCHITECTURE.md §11.3, §17; run by
// `bun run --cwd apps/server game:backfill`). It never runs from a plugin.
//
// The generic migration (`packages/migrate`) maps the website columns of the
// legacy `quest` table onto `Quest` and keeps every other column under
// `legacyExtra.<column>`. The game plugin columns it does not know end up
// there: `law_module`, `quest_module_parameters`, `quest_module_map`,
// `quest_module_gamemode`, `quest_type`, `quest_removed`. This module turns
// them into `GameQuestDef` (law code, gamemode category, retired flag) and the
// normalised `Quest.filter`. Without it, imported quests have no law code and
// never progress, and the drop pool is empty. `importMissionDefs` (below)
// does the same for the team mission pool (`GameMissionDef`).
import {
	GameMissionDefModel,
	GameQuestDefModel,
	LawModuleModel,
	MvmMissionCompletionModel,
	QuestModel,
} from "@hype/db";
import {
	isUnreadableFilter,
	type LawFilter,
	legacyBehaviourChanges,
	readLegacyLaw,
	UNREADABLE_FILTER,
} from "@hype/game-contract";

import type { ObjectId } from "../core/types";
import { legacyQuestRule, UNSET_LAW_MODULE } from "./legacy-quest-rules";

interface LegacyRow {
	_id: ObjectId;
	legacyExtra?: Record<string, unknown>;
}

export interface QuestImportReport {
	/**
	 * Quests whose filter behaves differently than in legacy
	 * (`<legacyId>:placement|aliveCount`, §16.2 I22), for content review.
	 */
	behaviourChanges: string[];
	/** GameQuestDef rows written (inserted or updated). */
	defs: number;
	/** Quest.filter values written (only quests without a filter). */
	filters: number;
	/** Quests whose `law_module` matches no imported LawModule. */
	missingModule: number[];
	/** Quests with legacy plugin columns. */
	quests: number;
	/** Unknown legacy parameter tokens, for manual review. */
	unknownTokens: string[];
}

const str = (value: unknown): string =>
	value === null || value === undefined ? "" : String(value).trim();

const truthy = (value: unknown): boolean =>
	value === true || (value !== false && Number(value) > 0);

/** Adds the parts of a legacy rule that could not be read to `unknown`. */
function addUnread(
	unknown: Set<string>,
	read: ReturnType<typeof readLegacyLaw>
): void {
	for (const token of read.ok ? [] : read.unread) {
		unknown.add(token);
	}
}

/** LawModule `_id` and code by legacy `module_id`. */
async function lawModulesByLegacyId(): Promise<
	Map<string, { _id: ObjectId; code: string }>
> {
	const rows = await LawModuleModel.find(
		{ legacyId: { $ne: null } },
		{ code: 1, legacyId: 1 }
	).lean<{ _id: ObjectId; code: string; legacyId: number | string }[]>();
	return new Map(rows.map((r) => [String(r.legacyId), r]));
}

/**
 * The law columns of a quest. A quest that kept the database default (absorb
 * damage, no parameters) was counted by quest id in the 2019 plugin: its rule
 * comes from `legacy-quest-rules.ts` (titantf/titan#776).
 */
export function questLaw(x: Record<string, unknown>, legacyId: number) {
	const own = {
		gamemode: str(x.quest_module_gamemode),
		map: str(x.quest_module_map),
		module: str(x.law_module),
		parameters: str(x.quest_module_parameters),
	};
	const unset =
		own.module === UNSET_LAW_MODULE &&
		own.parameters === "" &&
		own.map === "" &&
		own.gamemode === "";
	const coded = unset ? legacyQuestRule(legacyId) : null;
	if (coded) {
		return { ...coded, module: "", noRule: false };
	}
	// An unset quest without a 2019 rule has no game event today: it must not
	// be handed out, and its default columns ("absorb damage, anywhere") must
	// never count (titantf/titan#776).
	return { code: null, ...own, noRule: unset };
}

/**
 * Upsert a quest's GameQuestDef. Matches the current values too, so an
 * unchanged def is not rewritten (no updatedAt bump) and a re-run reports 0
 * changes. True when it wrote.
 */
async function writeQuestDef(
	questId: ObjectId,
	def: {
		code: string;
		lawModuleId: ObjectId | null;
		retired: boolean;
		type: string;
	}
): Promise<boolean> {
	if (await GameQuestDefModel.exists({ questId, ...def })) {
		return false;
	}
	await GameQuestDefModel.updateOne(
		{ questId },
		{ $set: def },
		{ upsert: true }
	);
	return true;
}

/** Writes a quest's filter; returns 1 when the stored filter changed. */
async function writeQuestFilter(
	questId: ObjectId,
	current: unknown,
	noRule: boolean,
	filter: LawFilter
): Promise<number> {
	if (noRule) {
		// Skip a filter that is already unreadable: updatedAt would change
		// and the import would count it again on every run.
		if (isUnreadableFilter(current as LawFilter)) {
			return 0;
		}
		const set = await QuestModel.updateOne(
			{ _id: questId },
			{ $set: { filter: UNREADABLE_FILTER } }
		);
		return set.modifiedCount;
	}
	if (current !== undefined && current !== null) {
		return 0;
	}
	const set = await QuestModel.updateOne(
		{ _id: questId, filter: { $in: [null] } },
		{ $set: { filter } }
	);
	return set.modifiedCount;
}

export async function importQuestDefs(): Promise<QuestImportReport> {
	const modules = await lawModulesByLegacyId();
	const byCode = new Map([...modules.values()].map((m) => [m.code, m]));
	const report: QuestImportReport = {
		behaviourChanges: [],
		defs: 0,
		filters: 0,
		missingModule: [],
		quests: 0,
		unknownTokens: [],
	};
	const unknown = new Set<string>();
	const cursor = QuestModel.collection.find<
		LegacyRow & { filter?: unknown; legacyId?: number | string }
	>(
		// One that staff changed on the website keeps their change (#1699).
		{ editedAt: null, legacyExtra: { $type: "object" } },
		{ projection: { filter: 1, legacyExtra: 1, legacyId: 1 } }
	);
	for await (const quest of cursor) {
		const x = quest.legacyExtra ?? {};
		report.quests += 1;
		const law = questLaw(x, Number(quest.legacyId ?? 0));
		const module =
			law.code === null ? modules.get(law.module) : byCode.get(law.code);
		if (!module) {
			report.missingModule.push(Number(quest.legacyId ?? 0));
		}
		// A rule with a part that can't be read counts nothing (#776).
		const parsed = readLegacyLaw(law.parameters, law.map, law.gamemode);
		for (const change of legacyBehaviourChanges(law.parameters)) {
			report.behaviourChanges.push(`${str(quest.legacyId)}:${change}`);
		}
		addUnread(unknown, parsed);
		const written = await writeQuestDef(quest._id, {
			code: module?.code ?? "",
			lawModuleId: module?._id ?? null,
			retired: truthy(x.quest_removed) || law.noRule,
			type: str(x.quest_type),
		});
		if (written) {
			report.defs += 1;
		}
		report.filters += await writeQuestFilter(
			quest._id,
			quest.filter,
			law.noRule,
			parsed.filter
		);
	}
	report.unknownTokens = [...unknown].sort();
	return report;
}

/* --------------------------------- missions --------------------------------- */
//
// The game plugin's team mission pool lives in a legacy table also named
// `mission` (`id`, `name`, `points`, `score`, `law_module`, `enabled`,
// `gamemode`, `map`, `law_parameters`; titan/mission/function.sp). The website
// schema inferred `mission` as the classic MvM completion table, so
// `statsLegacyTableMap.mission` sends whatever the dump holds under that name
// to `mvm_mission_completions`. The two shapes share no column, so the
// migration keeps every team-mission column under `legacyExtra` (and the
// required completion fields stay empty). This step recognises those rows by
// shape, turns them into `GameMissionDef` (key `legacy-<id>`), then removes
// the misplaced copy so it does not pollute the MvM statistics. Real MvM
// completions (with a `steamId`) are never touched. When the dump holds the
// MvM completion table instead, nothing matches and the step is a no-op.
// Since the stage 2 import (8 Dec 2026) @hype/migrate maps the team mission
// shape straight to GameMissionDef with the same key (mappings/stage2.ts), so
// this step only repairs databases imported before it.

export interface MissionImportReport {
	/** GameMissionDef rows written (inserted or updated). */
	defs: number;
	/** Team-mission rows found in `mvm_mission_completions`. */
	found: number;
	/** Rows whose `law_module` matches no imported LawModule (kept for a re-run). */
	missingModule: number[];
	/** Misplaced rows removed from `mvm_mission_completions`. */
	removed: number;
	/** Unknown legacy parameter tokens, for manual review. */
	unknownTokens: string[];
}

/** Mongo filter for a team-mission row misplaced into the completion collection. */
export const MISPLACED_TEAM_MISSION_FILTER = {
	"legacyExtra.law_module": { $exists: true },
	"legacyExtra.name": { $exists: true },
	steamId: { $in: [null, ""] },
} as const;

const int = (value: unknown, fallback: number): number => {
	const n = Math.trunc(Number(value));
	return Number.isFinite(n) ? n : fallback;
};

/** JSON with sorted keys, to compare stored and computed defs. */
function canonical(value: unknown): string {
	if (Array.isArray(value)) {
		return `[${value.map(canonical).join(",")}]`;
	}
	if (value && typeof value === "object" && !(value instanceof Date)) {
		const entries = Object.entries(value as Record<string, unknown>)
			.filter(([, v]) => v !== undefined)
			.sort(([a], [b]) => a.localeCompare(b));
		return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`;
	}
	return JSON.stringify(value ?? null);
}

export async function importMissionDefs(): Promise<MissionImportReport> {
	const modules = await lawModulesByLegacyId();
	const report: MissionImportReport = {
		defs: 0,
		found: 0,
		missingModule: [],
		removed: 0,
		unknownTokens: [],
	};
	const unknown = new Set<string>();
	const completions = MvmMissionCompletionModel.collection;
	const cursor = completions.find<LegacyRow & { legacyId?: number | string }>(
		MISPLACED_TEAM_MISSION_FILTER,
		{ projection: { legacyExtra: 1, legacyId: 1 } }
	);
	for await (const row of cursor) {
		const x = row.legacyExtra ?? {};
		const id = int(row.legacyId ?? x.id, 0);
		report.found += 1;
		const module = modules.get(str(x.law_module));
		if (!(module && id > 0)) {
			report.missingModule.push(id);
			continue;
		}
		const parsed = readLegacyLaw(str(x.law_parameters));
		addUnread(unknown, parsed);
		const key = `legacy-${id}`;
		const def = {
			code: module.code,
			// The legacy pool only drew `enabled = 1`; a missing column means enabled.
			enabled:
				x.enabled === undefined || x.enabled === null || truthy(x.enabled),
			filter: parsed.filter,
			gamemode: str(x.gamemode),
			lawModuleId: module._id,
			legacyId: id,
			map: str(x.map),
			name: str(x.name) || `Mission ${id}`,
			points: Math.max(1, int(x.points, 1)),
			score: Math.max(0, int(x.score, 0)),
		};
		const current = await GameMissionDefModel.findOne(
			{ key },
			{
				code: 1,
				enabled: 1,
				filter: 1,
				gamemode: 1,
				lawModuleId: 1,
				legacyId: 1,
				map: 1,
				name: 1,
				points: 1,
				score: 1,
			}
		).lean<Record<string, unknown>>();
		const { _id: _ignored, ...stored } = current ?? {};
		if (!current || canonical(stored) !== canonical(def)) {
			await GameMissionDefModel.updateOne(
				{ key },
				{ $set: def },
				{ runValidators: true, upsert: true }
			);
			report.defs += 1;
		}
		const removed = await completions.deleteOne({
			_id: row._id,
			...MISPLACED_TEAM_MISSION_FILTER,
		});
		report.removed += removed.deletedCount;
	}
	report.unknownTokens = [...unknown].sort();
	return report;
}
