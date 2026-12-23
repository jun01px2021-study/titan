// Changing the templates of a mission (#1618): what a template sets as the
// robot, tank or squad its fields show, and back. Only the keys that changed
// are written again, so the rest of the block stays as the file had it.

import { nodesOf, replaceMatching, textOf } from "./key-nodes";
import { isKey, type KvNode } from "./keyvalues";
import type { Mission, Spawner } from "./mission";
import { scheduleNodes, spawnerNodes } from "./pop-export";
import { robotLabel } from "./robots";
import { partsOf, type Single } from "./squad";
import { templateKind } from "./templates";

/** The number at the end of a copy's name. */
const NUMBER = /_\d+$/;
const BETWEEN_WORDS = /[^\p{L}\p{N}]+/u;

const plain = (name: string) => name.trim().toLowerCase();

export const sameName = (a: string, b: string): boolean =>
	plain(a) === plain(b);

/** What a node sends, with the same ids every time it is read. */
export const spawnerAt = (node: KvNode, id: string): Spawner | null =>
	partsOf({ id, kind: "raw", node: { key: "Squad", value: [node] } })[0]
		?.robot ?? null;

/** The robot or tank a template sets up, null for one of a squad. */
export function templateRobot(node: KvNode, id: string): Single | null {
	const kind = templateKind(node);
	if (kind === "waveSpawn") {
		return null;
	}
	const key = kind === "tank" ? "Tank" : "TFBot";
	const robot = spawnerAt({ key, value: node.value }, id);
	return robot && robot.kind !== "raw" ? robot : null;
}

const written = (robot: Single | null): readonly KvNode[] =>
	nodesOf(spawnerNodes(robot)[0]);

const isSame = (a: KvNode, b: KvNode) =>
	JSON.stringify(a) === JSON.stringify(b);

/** The keys called `key` as they are after a change, old ones as they were. */
function changedKey(
	key: string,
	{
		after,
		before,
		nodes,
	}: Record<"after" | "before" | "nodes", readonly KvNode[]>
): readonly KvNode[] {
	const named = (list: readonly KvNode[]) =>
		list.filter((node) => isKey(node, key));
	const [old, was, now] = [named(nodes), named(before), named(after)];
	if (was.length === now.length && was.every((one, i) => isSame(one, now[i]))) {
		return nodes;
	}
	const kept = old.length === was.length ? old : was;
	return replaceMatching(
		nodes,
		(node) => isKey(node, key),
		now.map((one) => kept[was.findIndex((other) => isSame(other, one))] ?? one)
	);
}

/** The template set up as `robot`, its other keys as they were written. */
export function withRobot(node: KvNode, robot: Single): KvNode {
	const before = written(templateRobot(node, ""));
	const after = written(robot);
	const keys = new Set([...before, ...after].map(({ key }) => plain(key)));
	let nodes = nodesOf(node);
	for (const key of keys) {
		nodes = changedKey(key, { after, before, nodes });
	}
	return { ...node, value: [...nodes] };
}

/** `base`, or with the first number that makes it a name of its own. */
export function freshName(names: readonly string[], base: string): string {
	const taken = new Set(names.map(plain));
	const stem = base.replace(NUMBER, "");
	let name = base;
	for (let next = 2; taken.has(plain(name)); next += 1) {
		name = `${stem}_${next}`;
	}
	return name;
}

/** A template that starts from a robot, with a name of its own. */
export function newTemplate(robot: Single, names: readonly string[]): KvNode {
	const label = robot.kind === "tank" ? "Tank" : robotLabel(robot);
	const words = label.split(BETWEEN_WORDS).filter(Boolean);
	const base = words[0] === "T" ? words : ["T", ...words];
	return {
		key: freshName(names, base.join("_")),
		value: [...written(robot)],
	};
}

/** How many times each template is named, by its name in lower case. */
export function templateUses(mission: Mission): ReadonlyMap<string, number> {
	const uses = new Map<string, number>();
	const count = (nodes: readonly KvNode[]) => {
		for (const node of nodes) {
			if (Array.isArray(node.value)) {
				count(node.value);
			} else if (isKey(node, "Template")) {
				const name = plain(node.value);
				uses.set(name, (uses.get(name) ?? 0) + 1);
			}
		}
	};
	count(scheduleNodes(mission));
	return uses;
}

/** The mission with a template under another name, everywhere it is named. */
export function renameTemplate(
	mission: Mission,
	at: number,
	name: string
): Mission {
	const from = mission.templates[at]?.key ?? "";
	const renamed = (nodes: readonly KvNode[]): KvNode[] =>
		nodes.map((node) => {
			if (Array.isArray(node.value)) {
				return { ...node, value: renamed(node.value) };
			}
			return isKey(node, "Template") && sameName(textOf(node), from)
				? { ...node, value: name }
				: node;
		});
	const extraOf = <T extends { extra: KvNode[] }>(one: T): T => ({
		...one,
		extra: renamed(one.extra),
	});
	const sent = (spawner: Spawner | null): Spawner | null => {
		if (spawner?.kind === "raw") {
			const [node = spawner.node] = renamed([spawner.node]);
			return { ...spawner, node };
		}
		if (spawner?.kind === "bot" && sameName(spawner.template, from)) {
			return { ...extraOf(spawner), template: name };
		}
		return spawner && extraOf(spawner);
	};
	return {
		...extraOf(mission),
		missions: mission.missions.map((entry) => ({
			...extraOf(entry),
			spawner: sent(entry.spawner),
		})),
		templates: renamed(mission.templates).map((node, i) =>
			i === at ? { ...node, key: name } : node
		),
		waves: mission.waves.map((wave) => ({
			...extraOf(wave),
			spawns: wave.spawns.map((spawn) => ({
				...extraOf(spawn),
				spawner: sent(spawn.spawner),
			})),
		})),
	};
}
