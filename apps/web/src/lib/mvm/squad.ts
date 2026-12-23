// Squad, RandomChoice and Mob spawners as robots the editor can show and
// change (#1303). The document keeps them as the KeyValues they came in as
// (./mission RawSpawner); a change rewrites only the robot it is made to, so
// every other key and robot of the block stays as written.

import type { KvNode } from "./keyvalues";
import type { Bot, RawSpawner, Spawner, Tank, WaveSpawn } from "./mission";
import { numberOf } from "./numbers";
import { spawnerNodes } from "./pop-export";
import { readSpawner } from "./pop-import";
import { faceOf, type RobotFace } from "./robots";

/** One robot or tank sent on its own. */
export type Single = Bot | Tank;

interface Member {
	/** Its place among the block's keys. */
	at: number;
	robot: Single;
}

/** One thing a group sends: a robot, a tank, a sentry gun or a group. */
interface Part {
	at: number;
	robot: Spawner;
}

/** How a group is sent: all together, or one of them picked by chance. */
export const GROUP_KINDS = ["Squad", "RandomChoice"] as const;
export type GroupKind = (typeof GROUP_KINDS)[number];

const childrenOf = (node: KvNode): KvNode[] =>
	Array.isArray(node.value) ? node.value : [];

/** The same ids every time the block is read, so fields keep their focus. */
function withIds(robot: Single, id: string): Single {
	if (robot.kind === "tank") {
		return { ...robot, id };
	}
	return {
		...robot,
		characterAttributes: robot.characterAttributes.map((row, i) => ({
			...row,
			id: `${id}-c${i}`,
		})),
		id,
		itemAttributes: robot.itemAttributes.map((entry, i) => ({
			...entry,
			attributes: entry.attributes.map((row, j) => ({
				...row,
				id: `${id}-i${i}-${j}`,
			})),
			id: `${id}-i${i}`,
		})),
	};
}

/** Everything that is sent and stands directly in the block, in order. */
export function partsOf(raw: RawSpawner): Part[] {
	return childrenOf(raw.node).flatMap((node, at) => {
		const robot = readSpawner(node);
		if (!robot) {
			return [];
		}
		const id = `${raw.id}-${at}`;
		return [
			{
				at,
				robot: robot.kind === "raw" ? { ...robot, id } : withIds(robot, id),
			},
		];
	});
}

/** The robots and tanks among them. */
export const membersOf = (raw: RawSpawner): Member[] =>
	partsOf(raw).flatMap(({ at, robot }) =>
		robot.kind === "raw" ? [] : [{ at, robot }]
	);

const withChildren = (raw: RawSpawner, value: KvNode[]): RawSpawner => ({
	...raw,
	node: { key: raw.node.key, value },
});

/** The block with other keys in the place of the one at `at`. */
export const putNodes = (
	raw: RawSpawner,
	at: number,
	written: readonly KvNode[]
): RawSpawner =>
	withChildren(
		raw,
		childrenOf(raw.node).flatMap((node, i) => (i === at ? written : [node]))
	);

/** The block with the robot at key `at` changed, or taken out with null. */
export const setMember = (
	raw: RawSpawner,
	at: number,
	robot: Spawner | null
): RawSpawner => putNodes(raw, at, spawnerNodes(robot));

/** The block with more in it, after the last thing it sends. */
export function addNodes(
	raw: RawSpawner,
	added: readonly KvNode[]
): RawSpawner {
	const nodes = childrenOf(raw.node);
	const after = partsOf(raw).at(-1)?.at ?? nodes.length - 1;
	return withChildren(raw, [
		...nodes.slice(0, after + 1),
		...added,
		...nodes.slice(after + 1),
	]);
}

/** The block with one more robot, after its last one. */
export const addMember = (raw: RawSpawner, robot: Single): RawSpawner =>
	addNodes(raw, spawnerNodes(robot));

/** The block with a copy of the robot at key `at` beside it. */
export function repeatMember(raw: RawSpawner, at: number): RawSpawner {
	return withChildren(
		raw,
		childrenOf(raw.node).flatMap((node, i) =>
			i === at ? [node, node] : [node]
		)
	);
}

/** One robot as the first of a new group. */
export const groupOf = (robot: Single, key: GroupKind): RawSpawner => ({
	id: robot.id,
	kind: "raw",
	node: { key, value: spawnerNodes(robot) },
});

/** The group sent in the other way, its robots and keys kept. */
export const regroup = (raw: RawSpawner, key: GroupKind): RawSpawner => ({
	...raw,
	node: { key, value: raw.node.value },
});

/** The robot of a group that holds nothing else, to send it on its own. */
export function onlyMember(raw: RawSpawner): Single | null {
	const [first, ...more] = membersOf(raw);
	return first && more.length === 0 && childrenOf(raw.node).length === 1
		? first.robot
		: null;
}

/** Whether robots can be added to and taken from the block one by one. */
export const isGroup = (raw: RawSpawner): boolean =>
	["mob", "randomchoice", "squad"].includes(raw.node.key.toLowerCase());

const isRandom = (raw: RawSpawner): boolean =>
	raw.node.key.toLowerCase() === "randomchoice";

/** The pictures of everything a spawner sends, groups inside groups too. */
export function facesOf(
	spawner: Spawner | null,
	templates: readonly KvNode[] = []
): RobotFace[] {
	if (!spawner) {
		return [];
	}
	if (spawner.kind !== "raw") {
		return [faceOf(spawner, templates)];
	}
	if (spawner.node.key.toLowerCase() === "sentrygun") {
		return [{ giant: false, label: "Sentry gun", look: "sentry" }];
	}
	return childrenOf(spawner.node).flatMap((node) =>
		facesOf(readSpawner(node), templates)
	);
}

/** "Squad", "Random pick" or the block's own key, for a card's title. */
export function groupLabel(raw: RawSpawner): string {
	const key = raw.node.key.toLowerCase();
	const labels: Readonly<Record<string, string>> = {
		mob: "Mob",
		randomchoice: "Random pick",
		sentrygun: "Sentry gun",
		squad: "Squad",
	};
	return labels[key] ?? raw.node.key;
}

/** One picture of a wave with how many come; null when that is not known. */
export interface FaceCount {
	count: number | null;
	face: RobotFace;
}

const add = (a: number | null, b: number | null) =>
	a === null || b === null ? null : a + b;

/** How many of each robot of a group come, when the count says it. */
function shareOf(spawn: WaveSpawn, robots: number): number | null {
	const total = numberOf(spawn.totalCount || "1");
	const chance = spawn.spawner?.kind === "raw" && isRandom(spawn.spawner);
	if (total === null || spawn.support === "unlimited" || chance) {
		return null;
	}
	return total % robots === 0 ? total / robots : null;
}

/** What a wave sends, one entry a kind of robot, as the game's HUD shows it. */
export function tallyFaces(
	spawns: readonly WaveSpawn[],
	templates: readonly KvNode[] = []
): FaceCount[] {
	const tally = new Map<string, FaceCount>();
	for (const spawn of spawns) {
		const faces = facesOf(spawn.spawner, templates);
		const share = shareOf(spawn, faces.length);
		for (const face of faces) {
			const key = `${face.look}:${face.giant}`;
			const old = tally.get(key);
			tally.set(key, {
				count: old ? add(old.count, share) : share,
				face: old?.face ?? face,
			});
		}
	}
	return [...tally.values()];
}
