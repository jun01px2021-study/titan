// Moving and duplicating squads together (#1618), in one wave or from one to
// another.

import { type Mission, newWave, type WaveSpawn, withNewIds } from "./mission";
import { withKnownWaits } from "./presets/pieces";

type Ids = ReadonlySet<string>;

/** A place in a wave: before the squad `at`, counting the ones that stay. */
export interface SquadPlace {
	at?: number;
	waveId: string;
}

/**
 * The mission with the squads together in one place, in the order they had;
 * at the wave's end without `at`. One that comes from another wave forgets a
 * wait for a squad it left behind.
 */
export function moveSpawns(
	mission: Mission,
	ids: Ids,
	{ at, waveId }: SquadPlace
): Mission {
	const moves = ({ id }: WaveSpawn) => ids.has(id);
	const moving = mission.waves.flatMap((wave) => wave.spawns.filter(moves));
	const known = mission.waves.some((wave) => wave.id === waveId);
	if (!known || moving.length === 0) {
		return mission;
	}
	return {
		...mission,
		waves: mission.waves.map((wave) => {
			const staying = wave.spawns.filter((spawn) => !moves(spawn));
			if (wave.id === waveId) {
				const fitted = withKnownWaits(moving, { spawns: staying });
				const arrived = moving.map((spawn, i) =>
					wave.spawns.includes(spawn) ? spawn : (fitted[i] ?? spawn)
				);
				const place = at ?? staying.length;
				return {
					...wave,
					spawns: [
						...staying.slice(0, place),
						...arrived,
						...staying.slice(place),
					],
				};
			}
			return staying.length < wave.spawns.length
				? { ...wave, spawns: staying }
				: wave;
		}),
	};
}

/**
 * A list after one of a group was dragged from `from` to `to`: the whole group
 * goes there, together. A step of one goes past the next item that is not in
 * the group.
 */
export function moveGroup<T extends { id: string }>(
	items: readonly T[],
	ids: Ids,
	from: number,
	to: number
): T[] {
	const inGroup = ({ id }: T) => ids.has(id);
	const moving = items.filter(inGroup);
	const staying = items.filter((item) => !inGroup(item));
	const placed = (place: number) => [
		...staying.slice(0, place),
		...moving,
		...staying.slice(place),
	];
	const at = items
		.filter((_, i) => i !== from)
		.slice(0, to)
		.filter((item) => !inGroup(item)).length;
	const next = placed(at);
	return next.every((item, i) => item === items[i])
		? placed(Math.max(0, at + Math.sign(to - from)))
		: next;
}

/** The squads in a new wave at the end, and that wave's id. */
export function moveToNewWave(
	mission: Mission,
	ids: Ids
): { mission: Mission; waveId: string } {
	const wave = { ...newWave(), spawns: [] };
	const ready = { ...mission, waves: [...mission.waves, wave] };
	return {
		mission: moveSpawns(ready, ids, { waveId: wave.id }),
		waveId: wave.id,
	};
}

/** Copies of the squads after the last of them, and the copies' ids. */
export function duplicateSpawns(
	mission: Mission,
	ids: Ids
): { copies: string[]; mission: Mission } {
	const copies: string[] = [];
	const waves = mission.waves.map((wave) => {
		const added = wave.spawns
			.filter(({ id }) => ids.has(id))
			.map((spawn) => withNewIds(spawn));
		if (added.length === 0) {
			return wave;
		}
		copies.push(...added.map(({ id }) => id));
		const end = wave.spawns.findLastIndex(({ id }) => ids.has(id)) + 1;
		return {
			...wave,
			spawns: [
				...wave.spawns.slice(0, end),
				...added,
				...wave.spawns.slice(end),
			],
		};
	});
	return { copies, mission: { ...mission, waves } };
}
