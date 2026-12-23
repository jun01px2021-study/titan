// How many of a squad come (#1618). A crowd of small robots, one giant or one
// tank, and a squad always whole: numbers nobody changed follow what is sent.

import type { KvNode } from "./keyvalues";
import { placeSpawn, spotsOf } from "./map-spots";
import { newWaveSpawn, type Spawner, type WaveSpawn } from "./mission";
import { numberOf } from "./numbers";
import type { RobotFace } from "./robots";
import { facesOf } from "./squad";
import { MOST_ROBOTS } from "./wave-timeline";

type Numbers = Pick<WaveSpawn, "maxActive" | "spawnCount" | "totalCount">;

const CROWD = 16;
const CROWD_ALIVE = 8;

const numbers = (total: number, alive: number, together: number): Numbers => ({
	maxActive: String(alive),
	spawnCount: String(together),
	totalCount: String(total),
});

const crowd = (): Numbers => {
	const { maxActive, spawnCount, totalCount } = newWaveSpawn();
	return { maxActive, spawnCount, totalCount };
};

const isBig = ({ giant, look }: RobotFace) =>
	giant || look === "tank" || look === "buster" || look === "sentry";

const isSquad = (spawner: Spawner | null) =>
	spawner?.kind === "raw" && spawner.node.key.toLowerCase() === "squad";

/** The numbers a new squad of this starts with. */
export function numbersFor(
	spawner: Spawner,
	templates: readonly KvNode[] = []
): Numbers {
	const faces = facesOf(spawner, templates);
	const size = faces.length;
	if (size > 0 && isSquad(spawner)) {
		const groups = faces.some(isBig) ? 1 : Math.ceil(CROWD / size);
		const alive = Math.min(groups, Math.floor(CROWD_ALIVE / size));
		return numbers(groups * size, Math.max(1, alive) * size, size);
	}
	return size > 0 && faces.every(isBig) ? numbers(1, 1, 1) : crowd();
}

const isSame = (a: Numbers, b: Numbers) =>
	a.maxActive === b.maxActive &&
	a.spawnCount === b.spawnCount &&
	a.totalCount === b.totalCount;

/** As many groups as before, of a squad that is now `size` robots. */
function resized(spawn: WaveSpawn, size: number): Partial<Numbers> {
	const together = numberOf(spawn.spawnCount);
	const total = numberOf(spawn.totalCount);
	const alive = numberOf(spawn.maxActive);
	if (!(together && total && alive) || size === 0) {
		return {};
	}
	const groups = Math.max(1, Math.round(total / together));
	const room = Math.min(alive / together, MOST_ROBOTS / size);
	return numbers(groups * size, Math.max(1, Math.floor(room)) * size, size);
}

/** What says that something else is sent, and not only a setting of it. */
function shapeOf(spawner: Spawner | null): string {
	if (spawner?.kind === "bot") {
		return `${spawner.botClass} ${spawner.template}`;
	}
	return spawner?.kind === "raw"
		? `${spawner.node.key} ${facesOf(spawner).length}`
		: (spawner?.kind ?? "");
}

/**
 * The squad with something else to send. Numbers that are still those it
 * started with become those of the new robots, a squad that grows or shrinks
 * still comes whole, and robots and tanks start where the map has them.
 */
export function withSpawner(
	spawn: WaveSpawn,
	spawner: Spawner | null,
	{ map, templates }: { map: string; templates: readonly KvNode[] }
): WaveSpawn {
	const old = spawn.spawner;
	const next = { ...spawn, spawner };
	if (!spawner || shapeOf(old) === shapeOf(spawner)) {
		return next;
	}
	const started = old ? numbersFor(old, templates) : crowd();
	const fitting = () =>
		isSquad(old) && isSquad(spawner)
			? resized(spawn, facesOf(spawner, templates).length)
			: {};
	const has = spawn.where.some((name) => name.trim());
	const where = has ? spawn.where : [...spotsOf(map).robots];
	return placeSpawn(
		{
			...next,
			...(isSame(spawn, started) ? numbersFor(spawner, templates) : fitting()),
			where: spawner.kind === "tank" ? [] : where,
		},
		map
	);
}
