// `playtime:active:<mode>:<class>` seconds (#779): active time by game mode
// and class, for the Maniac titles (services/titles/maniac.ts).
//
// titan-players adds them on the same tick as the team seconds, while the
// player is on RED or BLU and not idle. What is stored never exceeds the
// flush's active seconds: the team seconds that passed the caps, less the AFK
// ones, on servers where play counts. A client can not gain time by naming
// more modes or classes.
import { isActiveClass, isActiveMode } from "@hype/contracts/maniac-titles";
import { PLAYTIME_ACTIVE } from "@hype/game-contract";

import { playPaysNothing } from "../core/idle-server";
import type { EventCtx } from "../core/registry";

/** Sent when the server runs no known mode: counts for the class only. */
const NO_MODE = "none";

export interface ActiveEntry {
	className: string;
	mode: string;
	seconds: number;
}

/** The active seconds a counter carries, or null when it is another key. */
export function activeOf(entry: {
	delta: number;
	parts: string[];
}): ActiveEntry | null {
	const [kind, mode = "", className = "", more] = entry.parts;
	const known =
		kind === PLAYTIME_ACTIVE &&
		more === undefined &&
		(mode === NO_MODE || isActiveMode(mode)) &&
		isActiveClass(className);
	return known ? { className, mode, seconds: entry.delta } : null;
}

/** The class these seconds were mostly played as, or null without any. */
export function mostPlayedClass(entries: ActiveEntry[]): string | null {
	const seconds = new Map<string, number>();
	let most: string | null = null;
	for (const { className, seconds: more } of entries) {
		const sum = (seconds.get(className) ?? 0) + more;
		seconds.set(className, sum);
		if (sum > 0 && (most === null || sum > (seconds.get(most) ?? 0))) {
			most = className;
		}
	}
	return most;
}

/**
 * The seconds of one flush that count: on RED or BLU, not AFK, and only on our
 * own servers that are not idle ones.
 */
export function activeSeconds(
	ctx: EventCtx,
	played: { afk: number; team: { blu: number; red: number } }
): number {
	const { server } = ctx;
	const counts = server.trust === "official" && !playPaysNothing(server);
	return counts
		? Math.max(0, played.team.red + played.team.blu - played.afk)
		: 0;
}

/**
 * The `$inc` fields of a day bucket for these entries, `budget` seconds at
 * most together. The ids come from fixed lists, so they are safe as paths.
 */
export function activeIncrements(
	entries: readonly ActiveEntry[],
	budget: number
): Record<string, number> {
	const add: Record<string, number> = {};
	let left = budget;
	for (const { className, mode, seconds } of entries) {
		const kept = Math.min(seconds, left);
		if (kept <= 0) {
			continue;
		}
		left -= kept;
		const fields = [`classes.${className}`];
		if (mode !== NO_MODE) {
			fields.push(`modes.${mode}`);
		}
		for (const field of fields) {
			add[field] = (add[field] ?? 0) + kept;
		}
	}
	return add;
}
