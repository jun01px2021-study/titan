// Real players only, on the API's side (titantf/titan#1607). A rule that counts
// real players counts nothing in MvM, Machine Attacks or Attack on Teufort, and
// the game servers check that per event. This refuses the progress when a server
// sends it all the same (plugins from before the rule, or a wrong mode there).
//
// The mode is what the API knows: the server's tags and the map of the session
// the counter was sent in, never the event's own words. A late event is judged
// by the map it was played on, not the one the server runs now: the game sends
// its counters before a session ends, so they carry that session's id. Nothing
// is taken back: progress and rewards from before stay, a refused key is in the
// event's audit, and the section is sent again so the game shows the true number.
import { isPlayersOnly, ROBOT_MODES } from "@hype/contracts/law-bots";
import {
	GamePresenceModel,
	GameServerModel,
	type mongoose,
	ServerLiveModel,
} from "@hype/db";
import { type LawFilter, LawFilterSchema } from "@hype/game-contract";

import { refuseIdleLaw } from "../core/idle-server";
import type { CounterEntryInput, EventCtx } from "../core/registry";
import { taskLaw } from "./bot-tasks";
import { type GameServerAt, gameFit, mapFit, serverModes } from "./game-fit";
import { counterMap } from "./session-map";

/** Where a player is: the server, its map, and whether they play bots alone. */
export interface PlayerPlace extends GameServerAt {
	/** There are bots and no second real player. */
	botsAlone: boolean;
}

const MVM_MAP = /^mvm_/iu;

const readLaw = (raw: unknown): LawFilter | null => {
	const parsed = LawFilterSchema.safeParse(raw ?? {});
	return parsed.success ? parsed.data : null;
};

/** Is every enemy here a robot (MvM, Machine Attacks, Attack on Teufort)? */
export function isRobotPlace({ map, tags }: GameServerAt): boolean {
	const modes = serverModes(tags);
	return (
		MVM_MAP.test(map) ||
		(modes.length > 0 && modes.every((mode) => ROBOT_MODES.includes(mode.name)))
	);
}

/** Can a daily contract with this rule progress where the player is? */
export function countsAt(
	raw: unknown,
	code: string,
	place: PlayerPlace
): boolean {
	const filter = readLaw(raw);
	if (!filter) {
		return false;
	}
	if (isPlayersOnly(filter) && (place.botsAlone || isRobotPlace(place))) {
		return false;
	}
	return (
		gameFit(filter, code, serverModes(place.tags)) !== "elsewhere" &&
		mapFit(filter, place.map) !== false
	);
}

/**
 * On a robot server, or alone with bots, the contracts that can progress there;
 * all of them anywhere else, and when none can.
 */
export function offeredAt<T extends { code: string; filter: unknown }>(
	rows: readonly T[],
	place: PlayerPlace | null
): readonly T[] {
	if (!(place && (place.botsAlone || isRobotPlace(place)))) {
		return rows;
	}
	const here = rows.filter((row) => countsAt(row.filter, row.code, place));
	return here.length > 0 ? here : rows;
}

async function botsAlone(serverId: mongoose.Types.ObjectId): Promise<boolean> {
	const live = await ServerLiveModel.findOne(
		{ serverId },
		{ bots: 1, players: 1 }
	).lean<{ bots?: number; players?: number }>();
	return (live?.bots ?? 0) > 0 && (live?.players ?? 0) < 2;
}

/** Where the player is right now; null when they are on no server of ours. */
export async function playerPlace(
	steamId: string,
	session?: mongoose.ClientSession
): Promise<PlayerPlace | null> {
	const opts = session ? { session } : {};
	const at = await GamePresenceModel.findOne(
		{ endedAt: null, steamId },
		{ map: 1, serverId: 1 },
		opts
	)
		.sort({ startedAt: -1 })
		.lean<{ map?: string | null; serverId: mongoose.Types.ObjectId }>();
	if (!at) {
		return null;
	}
	const server = await GameServerModel.findById(
		at.serverId,
		{ tags: 1 },
		opts
	).lean<{ tags?: string[] }>();
	return {
		botsAlone: await botsAlone(at.serverId),
		map: at.map ?? "",
		tags: server?.tags ?? [],
	};
}

/** Where an event comes from; on the website, where its player is. */
export async function eventPlace(ctx: EventCtx): Promise<PlayerPlace | null> {
	if (ctx.origin === "site") {
		return ctx.steamId ? playerPlace(ctx.steamId, ctx.session) : null;
	}
	return {
		botsAlone: await botsAlone(ctx.server._id),
		map: await counterMap(ctx),
		tags: ctx.server.tags,
	};
}

/**
 * The entries of a counter batch that may count. Those of a rule for real
 * players, sent from a robot place, are refused (see the top of this file).
 */
export async function refuseRobotPlace(
	ctx: EventCtx,
	section: "challenges" | "contracts" | "quests",
	entries: CounterEntryInput[],
	ruleOf: (entry: CounterEntryInput) => unknown
): Promise<{ allowed: CounterEntryInput[]; refused: string[] }> {
	const playersOnly = new Set(
		entries.filter((entry) => {
			const filter = readLaw(ruleOf(entry));
			return filter !== null && isPlayersOnly(filter);
		})
	);
	if (
		playersOnly.size === 0 ||
		!isRobotPlace({ map: await counterMap(ctx), tags: ctx.server.tags })
	) {
		return { allowed: entries, refused: [] };
	}
	const refused = [...playersOnly].map((entry) => entry.key);
	ctx.audit({ [`${section}PlayersOnly`]: refused });
	if (ctx.steamId) {
		ctx.touch(ctx.steamId, section);
	}
	return { allowed: entries.filter((e) => !playersOnly.has(e)), refused };
}

/**
 * The `contract:<runId>:<taskId>` counters of one run that may count: none of
 * play on an idle server (#1728), then `refuseRobotPlace`.
 */
export async function refuseTasks(
	ctx: EventCtx,
	entries: CounterEntryInput[],
	tasks: readonly (Parameters<typeof taskLaw>[0] & {
		_id: mongoose.Types.ObjectId;
		lawModuleId?: mongoose.Types.ObjectId | null;
	})[],
	modules: ReadonlyMap<string, string>
): Promise<{ allowed: CounterEntryInput[]; refused: string[] }> {
	const byId = new Map(tasks.map((task) => [String(task._id), task]));
	const lawOf = ({ parts }: CounterEntryInput) => {
		const task = byId.get(parts[1] ?? "");
		const module = modules.get(String(task?.lawModuleId)) ?? "";
		return task && { module, task };
	};
	const paid = refuseIdleLaw(
		ctx,
		"contracts",
		entries,
		(entry) => lawOf(entry)?.module
	);
	const may = await refuseRobotPlace(
		ctx,
		"contracts",
		paid.allowed,
		(entry) => {
			const law = lawOf(entry);
			return law && taskLaw(law.task, law.module).filter;
		}
	);
	return { allowed: may.allowed, refused: [...paid.refused, ...may.refused] };
}
