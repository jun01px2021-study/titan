// What a check stands next to and what one tap puts right (#919, #1618). A
// fix is plain data, only offered where it cannot make anything worse.

import type { Bot, Mission, Spawner, WaveSpawn } from "./mission";

/**
 * The setting a check is about, as the editor names its fields. "waits" is the
 * squads one waits for, "turns" the waves and times of a support mission.
 */
export type CheckField =
	| "extra"
	| "health"
	| "map"
	| "maxActive"
	| "scale"
	| "spawnCount"
	| "spawner"
	| "totalCount"
	| "totalCurrency"
	| "turns"
	| "waitBeforeStarting"
	| "waitBetweenSpawns"
	| "waits"
	| "waves"
	| "where";

/** New values for the mission, the squad or its one robot. */
export type CheckFix = {
	/** What the button says it does. */
	label: string;
} & (
	| { on: "mission"; patch: Partial<Mission> }
	| { on: "robot"; patch: Partial<Bot> }
	| { on: "squad"; patch: Partial<WaveSpawn> }
);

const fixRobot = (spawner: Spawner | null, fix: CheckFix): Spawner | null =>
	fix.on === "robot" && spawner?.kind === "bot"
		? { ...spawner, ...fix.patch }
		: spawner;

/** The mission with the fix put in, at the squad or support mission it is for. */
export function withFix(
	mission: Mission,
	{ entryId, spawnId }: { entryId?: string; spawnId?: string },
	fix: CheckFix
): Mission {
	if (fix.on === "mission") {
		return { ...mission, ...fix.patch };
	}
	if (entryId) {
		return {
			...mission,
			missions: mission.missions.map((entry) =>
				entry.id === entryId
					? { ...entry, spawner: fixRobot(entry.spawner, fix) }
					: entry
			),
		};
	}
	const fixSquad = (spawn: WaveSpawn): WaveSpawn =>
		fix.on === "squad"
			? { ...spawn, ...fix.patch }
			: { ...spawn, spawner: fixRobot(spawn.spawner, fix) };
	return {
		...mission,
		waves: mission.waves.map((wave) =>
			wave.spawns.some(({ id }) => id === spawnId)
				? {
						...wave,
						spawns: wave.spawns.map((spawn) =>
							spawn.id === spawnId ? fixSquad(spawn) : spawn
						),
					}
				: wave
		),
	};
}
