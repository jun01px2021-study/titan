// What a squad waits for (#1618). The game knows other squads by name only,
// so a squad that is picked without one gets one here.

import type { KvNode } from "./keyvalues";
import type { Wave, WaveSpawn } from "./mission";
import { spawnLabel } from "./mission-checks";
import { isOtherSpawn, otherInfo } from "./other-spawns";
import { facesOf, groupLabel } from "./squad";

export type WaitKey = "waitForAllDead" | "waitForAllSpawned";

/** What the squad is called: its own name, else its robots. */
export function squadTitle(
	wave: Wave,
	spawn: WaveSpawn,
	templates: readonly KvNode[] = []
): string {
	const { spawner } = spawn;
	if (spawn.name.trim()) {
		return spawnLabel(wave, spawn);
	}
	if (!spawner) {
		const other = spawn.extra.find(isOtherSpawn);
		const info = other && otherInfo("waveSpawn", other);
		return info?.label ?? spawnLabel(wave, spawn);
	}
	if (spawner.kind === "raw") {
		return groupLabel(spawner);
	}
	return facesOf(spawner, templates)[0]?.label ?? spawnLabel(wave, spawn);
}

export interface WaitPick {
	label: string;
	/** None when the wave has no squad by that name. */
	squad?: WaveSpawn;
	/** A squad's name, or its id behind a mark while it has none. */
	value: string;
}

const BY_ID = ":squad:";
const key = (name: string) => name.trim().toLowerCase();

/** Every squad this one can wait for, and the names it waits for now. */
export function waitPicks(
	wave: Wave,
	spawn: WaveSpawn,
	templates: readonly KvNode[] = []
): WaitPick[] {
	const picks = new Map<string, WaitPick>();
	for (const [i, other] of wave.spawns.entries()) {
		const value = other.name.trim() || `${BY_ID}${other.id}`;
		if (other.id !== spawn.id && !picks.has(key(value))) {
			picks.set(key(value), {
				label: `${i + 1}. ${squadTitle(wave, other, templates)}`,
				squad: other,
				value,
			});
		}
	}
	for (const name of [spawn.waitForAllSpawned, spawn.waitForAllDead]) {
		if (name.trim() && !picks.has(key(name))) {
			picks.set(key(name), { label: name.trim(), value: name.trim() });
		}
	}
	return [...picks.values()];
}

/** The pick that is set, whatever its capitals; none for nobody. */
export const pickedWait = (
	picks: readonly WaitPick[],
	name: string
): string | null =>
	(name.trim() && picks.find(({ value }) => key(value) === key(name))?.value) ||
	null;

/** The title, with a number behind it when the wave has that name already. */
function freeName(wave: Wave, title: string): string {
	const taken = new Set(wave.spawns.map(({ name }) => key(name)));
	let free = title;
	for (let n = 2; taken.has(key(free)); n += 1) {
		free = `${title} ${n}`;
	}
	return free;
}

/**
 * The wave with one squad waiting for another, or for nobody. Two squads can
 * share a name, and then the one that waits gets a new one: it would wait for
 * itself.
 */
export function waitFor(
	wave: Wave,
	id: string,
	on: WaitKey,
	pick: string | null,
	templates: readonly KvNode[] = []
): Wave {
	const other = wave.spawns.find((spawn) => pick === `${BY_ID}${spawn.id}`);
	const name = other
		? freeName(wave, squadTitle(wave, other, templates))
		: (pick ?? "");
	return {
		...wave,
		spawns: wave.spawns.map((spawn) => {
			if (spawn.id === id) {
				const clash = name !== "" && key(spawn.name) === key(name);
				return {
					...spawn,
					name: clash ? freeName(wave, spawn.name.trim()) : spawn.name,
					[on]: name,
				};
			}
			return spawn.id === other?.id ? { ...spawn, name } : spawn;
		}),
	};
}
