// Wildcard targets of a player contract task (#1003): weapons, weapon groups,
// map types, kill types and servers, each "any" (empty), a group or a list
// of picks. checkTargets validates the designer's picks; targetFilter turns
// them into the parts of the task's LawFilter the plugin matches. Servers are
// not in the filter: the API counts a task's progress only from the servers
// it names (taskCountsOn, used by the contracts section and counters).
import {
	killTypeOf,
	mapTypeOf,
	PLAYER_CONTRACT_MAX_IDS,
	PLAYER_CONTRACT_WEAPON_CLASSNAME_CHARS,
	playerContractTakesKillTypes,
	weaponGroupOf,
	weaponOf,
} from "@hype/contracts/player-contract-targets";
import type {
	PlayerContractClass,
	PlayerContractTaskInput,
} from "@hype/contracts/player-contracts";
import type { LawFilter, MapRule } from "@hype/game-contract";

import type { KnownServer } from "./catalog";
import { contractInvalid } from "./errors";

/** The target lists of a task, deduplicated (empty = any). */
export interface TaskTargets {
	killTypes: string[];
	mapTypes: string[];
	serverNames: string[];
	servers: string[];
	weaponGroups: string[];
	weapons: string[];
}

/** Target lists as the designer sends them or the task stores them. */
interface TargetLists {
	killTypes?: readonly string[];
	mapTypes?: readonly string[];
	weaponGroups?: readonly string[];
	weapons?: readonly string[];
}

interface TargetPick {
	classes: readonly PlayerContractClass[];
	label: string;
}

const uniq = (list: readonly string[] | undefined) => [...new Set(list ?? [])];

/** Weapon classnames and item definition indexes the task's weapons name. */
function weaponLists(t: TargetLists) {
	const names = new Set<string>();
	const ids = new Set<number>();
	for (const id of t.weaponGroups ?? []) {
		for (const c of weaponGroupOf(id)?.classnames ?? []) {
			names.add(c);
		}
	}
	for (const id of t.weapons ?? []) {
		const weapon = weaponOf(id);
		for (const c of weapon && "classnames" in weapon ? weapon.classnames : []) {
			names.add(c);
		}
		for (const d of weapon && "defindexes" in weapon ? weapon.defindexes : []) {
			ids.add(d);
		}
	}
	return {
		ids: [...ids],
		names: [...names].sort((a, b) => a.localeCompare(b)),
	};
}

/**
 * Validate a task's targets: known picks, kill types only on kill and assist
 * objectives, each pick usable by one of the task's classes, lists the plugin
 * can read, and servers from the designer's list.
 */
export function checkTargets(
	n: string,
	t: PlayerContractTaskInput,
	servers: readonly KnownServer[]
): TaskTargets {
	const out: TaskTargets = {
		killTypes: uniq(t.killTypes),
		mapTypes: uniq(t.mapTypes),
		serverNames: [],
		servers: uniq(t.servers),
		weaponGroups: uniq(t.weaponGroups),
		weapons: uniq(t.weapons),
	};
	if (out.killTypes.length > 0 && !playerContractTakesKillTypes(t.code)) {
		throw contractInvalid(
			`${n}: kill types work with kill and assist objectives only.`,
			"killTypes"
		);
	}
	const classes = new Set<PlayerContractClass>(t.classes);
	const picks: (TargetPick | undefined)[] = [
		...out.weaponGroups.map((id) => weaponGroupOf(id)),
		...out.weapons.map((id) => weaponOf(id)),
		...out.killTypes.map((id) => killTypeOf(id)),
	];
	for (const pick of picks) {
		if (!pick) {
			throw contractInvalid(`${n}: unknown target.`, "weapons");
		}
		if (classes.size > 0 && !pick.classes.some((c) => classes.has(c))) {
			throw contractInvalid(
				`${n}: none of the chosen classes can use ${pick.label}.`,
				"weapons"
			);
		}
	}
	if (out.mapTypes.some((id) => !mapTypeOf(id))) {
		throw contractInvalid(`${n}: unknown map type.`, "mapTypes");
	}
	const lists = weaponLists(out);
	const chars = lists.names.reduce((sum, c) => sum + c.length + 1, 1);
	if (
		chars > PLAYER_CONTRACT_WEAPON_CLASSNAME_CHARS ||
		lists.ids.length > PLAYER_CONTRACT_MAX_IDS
	) {
		throw contractInvalid(`${n}: too many weapons, pick fewer.`, "weapons");
	}
	const byId = new Map(servers.map((s) => [s.id, s.name]));
	for (const id of out.servers) {
		const name = byId.get(id);
		if (name === undefined) {
			throw contractInvalid(`${n}: that server is not available.`, "servers");
		}
		out.serverNames.push(name);
	}
	return out;
}

/** The LawFilter parts of a task's weapons, kill types and map types. */
export function targetFilter(t: TargetLists): {
	killTypes?: LawFilter["killTypes"];
	mapRules: MapRule[];
	self: NonNullable<LawFilter["self"]>;
} {
	const lists = weaponLists(t);
	const self: NonNullable<LawFilter["self"]> = {};
	if (lists.names.length > 0) {
		self.weaponClasses = { any: lists.names };
	}
	if (lists.ids.length > 0) {
		self.weapons = { any: lists.ids };
	}
	const kills = new Set<number>();
	for (const id of t.killTypes ?? []) {
		for (const k of killTypeOf(id)?.ids ?? []) {
			kills.add(k);
		}
	}
	const mapRules: MapRule[] = [];
	for (const id of uniq(t.mapTypes)) {
		const type = mapTypeOf(id);
		if (type) {
			mapRules.push({
				caseSensitive: false,
				match: "contains",
				pattern: type.pattern,
			});
		}
	}
	return {
		...(kills.size > 0 ? { killTypes: { any: [...kills] } } : {}),
		mapRules,
		self,
	};
}

/** Does a task (its stored data) count on this server? No servers = any. */
export function taskCountsOn(data: unknown, serverId: unknown): boolean {
	const servers = (data as { servers?: unknown } | null)?.servers;
	return (
		!Array.isArray(servers) ||
		servers.length === 0 ||
		servers.map(String).includes(String(serverId))
	);
}

interface OrderedTask {
	data?: unknown;
	goal?: number | null;
	progress?: number | null;
}

/**
 * Does task `i` still wait for the one before it (#1003, `data.after`)? The
 * task before a waiting one has no progress either, so one look back is enough.
 */
export function taskWaits(
	tasks: readonly OrderedTask[],
	i: number,
	progress: readonly number[] = tasks.map((t) => t.progress ?? 0)
): boolean {
	const after = (tasks[i]?.data as { after?: unknown } | null)?.after === true;
	return after && i > 0 && (progress[i - 1] ?? 0) < (tasks[i - 1]?.goal ?? 0);
}

/** Does this progress let a task start that waited with the stored one? */
export const nextTaskStarts = (
	tasks: readonly OrderedTask[],
	progress: readonly number[]
): boolean =>
	tasks.some((_, i) => taskWaits(tasks, i) && !taskWaits(tasks, i, progress));
