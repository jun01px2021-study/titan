// Read side of the law engine: the law module catalogue (`GET /law/modules`),
// the team mission pool (`GET /missions/pool`, legacy
// `Mission_GetSQLGamemodeTypes`) and the `law` bootstrap section (their revs).
import { createHash } from "node:crypto";

import { toldTask } from "@hype/contracts/law-bots";
import { GameMissionDefModel, LawModuleModel } from "@hype/db";
import {
	codeFitsObjective,
	LawFilterSchema,
	type LawModulesResponse,
	type LawServerSection,
	lawModuleClass,
	type MissionPoolResponse,
} from "@hype/game-contract";

import type { ObjectId } from "../core/types";

interface Revisioned {
	_id: ObjectId;
	updatedAt?: Date | null;
}

/**
 * Servers keep the missions they have until the rev changes, so change this
 * when the code gives them other rules or texts (#1607: who counts).
 */
const MISSION_TEXTS = "players-1";

/** Stable rev of a set of documents (ids + update times), 16 hex chars. */
function revOf(docs: readonly Revisioned[], salt = ""): string {
	const h = createHash("sha256").update(salt);
	for (const d of [...docs].sort((a, b) =>
		String(a._id).localeCompare(String(b._id))
	)) {
		h.update(`${String(d._id)}:${d.updatedAt?.getTime() ?? 0};`);
	}
	return h.digest("hex").slice(0, 16);
}

interface LawModuleLean extends Revisioned {
	code: string;
	description?: string | null;
	special?: string | null;
}

export async function lawModules(): Promise<LawModulesResponse> {
	const rows = await LawModuleModel.find(
		{},
		{ code: 1, description: 1, special: 1, updatedAt: 1 }
	)
		.sort({ code: 1, _id: 1 })
		.limit(2000)
		.lean<LawModuleLean[]>();
	return {
		items: rows.map((m) => ({
			class: lawModuleClass(m.code),
			code: m.code,
			description: m.description ?? "",
			id: String(m._id),
			special: m.special ?? "",
		})),
		rev: revOf(rows),
	};
}

interface MissionDefLean extends Revisioned {
	code: string;
	filter?: unknown;
	gamemode?: string | null;
	key: string;
	map?: string | null;
	name: string;
	points?: number | null;
	score?: number | null;
}

async function enabledMissions(): Promise<MissionDefLean[]> {
	return await GameMissionDefModel.find(
		{ enabled: true },
		{
			code: 1,
			filter: 1,
			gamemode: 1,
			key: 1,
			map: 1,
			name: 1,
			points: 1,
			score: 1,
			updatedAt: 1,
		}
	)
		.sort({ key: 1 })
		.limit(2000)
		.lean<MissionDefLean[]>();
}

/**
 * Legacy pool rule: `(gamemode LIKE %<category>% … OR LIKE %<server type>% OR
 * LIKE %All%) AND (map = '' OR map LIKE %<current map>%)`, case-sensitive,
 * and the mission's code must fit what the map is played for (#776: no
 * "Defend the Bomb" on an Attack on Teufort payload map).
 */
export function missionMatches(
	def: { code?: string | null; gamemode?: string | null; map?: string | null },
	query: {
		categories: string[];
		gamemode: string;
		map: string;
		objective?: string;
	}
): boolean {
	const tags = def.gamemode ?? "";
	const wanted = [...query.categories, query.gamemode, "All"].filter(
		(t) => t.length > 0
	);
	const gamemodeOk = wanted.some((t) => tags.includes(t));
	const map = def.map ?? "";
	const mapOk = map === "" || (query.map !== "" && map.includes(query.map));
	return (
		gamemodeOk &&
		mapOk &&
		codeFitsObjective(def.code ?? "", query.objective ?? "")
	);
}

export async function missionPool(query: {
	categories: string;
	gamemode: string;
	map: string;
	objective?: string;
}): Promise<MissionPoolResponse> {
	const all = await enabledMissions();
	const q = {
		categories: query.categories
			.split(",")
			.map((s) => s.trim())
			.filter(Boolean),
		gamemode: query.gamemode.trim(),
		map: query.map.trim(),
		objective: (query.objective ?? "").trim(),
	};
	const items = all
		.filter((d) => missionMatches(d, q))
		.map((d) => {
			const parsed = LawFilterSchema.safeParse(d.filter ?? {});
			const hasFilter = d.filter !== null && d.filter !== undefined;
			// A mission counts as it is stored; its name says who counts. A filter
			// that cannot be read is sent as none, without a note.
			const name = parsed.success
				? toldTask({ filter: parsed.data, module: d.code, text: d.name })
				: d.name;
			return {
				code: d.code,
				filter: hasFilter && parsed.success ? parsed.data : null,
				key: d.key,
				name,
				points: Math.max(1, Math.trunc(d.points ?? 1)),
				score: Math.max(0, Math.trunc(d.score ?? 0)),
			};
		});
	return { items, rev: revOf(all, MISSION_TEXTS) };
}

/** `law` bootstrap section. */
export async function loadLawServerSection(): Promise<LawServerSection> {
	const [modules, missions] = await Promise.all([
		LawModuleModel.find({}, { updatedAt: 1 }).limit(2000).lean<Revisioned[]>(),
		GameMissionDefModel.find({ enabled: true }, { updatedAt: 1 })
			.limit(2000)
			.lean<Revisioned[]>(),
	]);
	return {
		missions: missions.length,
		missionsRev: revOf(missions, MISSION_TEXTS),
		modules: modules.length,
		rev: revOf(modules),
	};
}
