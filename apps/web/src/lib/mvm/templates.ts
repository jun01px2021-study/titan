// The templates of a mission (#1618): a block of settings a robot, a tank or
// a squad starts from.

import { isKey, type KvNode } from "./keyvalues";
import { readSpawner } from "./pop-import";
import { type FaceLook, faceOf, type RobotFace } from "./robots";

export type TemplateKind = "bot" | "tank" | "waveSpawn";

/** Keys only a squad of a wave has. */
const SQUAD_KEYS = [
	"TotalCount",
	"MaxActive",
	"SpawnCount",
	"TotalCurrency",
	"WaitBetweenSpawns",
	"WaitBeforeStarting",
	"TFBot",
	"Tank",
	"Squad",
	"RandomChoice",
];
/** Keys only a tank has. */
const TANK_KEYS = [
	"Speed",
	"Skin",
	"StartingPathTrackNode",
	"OnKilledOutput",
	"OnBombDroppedOutput",
];

const hasOne = (nodes: readonly KvNode[], keys: readonly string[]) =>
	nodes.some((node) => keys.some((key) => isKey(node, key)));

/** What a template sets up, told by its keys; a robot unless they say so. */
export function templateKind(node: KvNode): TemplateKind {
	const nodes = Array.isArray(node.value) ? node.value : [];
	if (hasOne(nodes, SQUAD_KEYS)) {
		return "waveSpawn";
	}
	return hasOne(nodes, TANK_KEYS) && !hasOne(nodes, ["Class", "Skill"])
		? "tank"
		: "bot";
}

/** The picture of a template, under the name the mission gives it. */
export function templateFace(
	node: KvNode,
	templates: readonly KvNode[]
): RobotFace {
	const kind = templateKind(node);
	const set =
		kind === "bot" ? readSpawner({ key: "TFBot", value: node.value }) : null;
	const { giant, icon, look }: FaceLook =
		set?.kind === "bot"
			? faceOf({ ...set, template: set.template || node.key }, templates)
			: { giant: false, look: kind === "tank" ? "tank" : "unknown" };
	return { giant, icon, label: node.key, look };
}
