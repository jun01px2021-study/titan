// Reading and changing the keys of a mission block in place (#919): every
// change keeps the other keys, their order and the way they were written, so
// a mission that is opened and exported stays the same.

import {
	ANY_NAME,
	blockKeys,
	type KeyInfo,
	type KeyType,
	keyInfo,
} from "@hype/contracts/mvm/catalog/keys";

import type { KvNode } from "./keyvalues";

/** Kinds whose value is a `{ ... }` block. */
const BLOCK_TYPES: ReadonlySet<KeyType> = new Set([
	"attributes",
	"block",
	"itemAttributes",
	"lines",
	"output",
	"pairs",
]);

/** The value, when it is plain text. */
export const textOf = (node: KvNode | undefined): string =>
	typeof node?.value === "string" ? node.value : "";

/** The keys inside, when it is a block. */
export const nodesOf = (node: KvNode | undefined): readonly KvNode[] =>
	Array.isArray(node?.value) ? node.value : [];

const sameKey = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export const nodeOf = (nodes: readonly KvNode[], key: string) =>
	nodes.find((node) => sameKey(node.key, key));

/** The nodes with this key set to a text, added at the end when new. */
export function withText(
	nodes: readonly KvNode[],
	key: string,
	value: string
): KvNode[] {
	const old = nodeOf(nodes, key);
	return old
		? nodes.map((node) => (node === old ? { ...node, value } : node))
		: [...nodes, { key, value }];
}

/**
 * The nodes with those that `match` replaced, one for one in their places.
 * What is over is dropped, what is new goes to the end.
 */
export function replaceMatching(
	nodes: readonly KvNode[],
	match: (node: KvNode) => boolean,
	next: readonly KvNode[]
): KvNode[] {
	const rest = [...next];
	const kept = nodes.flatMap((node) => {
		if (!match(node)) {
			return [node];
		}
		const taken = rest.shift();
		return taken ? [taken] : [];
	});
	return [...kept, ...rest];
}

/** Whether the value has the shape its control sets. */
function fits(info: KeyInfo, node: KvNode): boolean {
	if (info.type === "raw") {
		return true;
	}
	const isBlock = Array.isArray(node.value);
	if (isBlock !== BLOCK_TYPES.has(info.type)) {
		return false;
	}
	return (
		(info.type !== "lines" && info.type !== "pairs") ||
		nodesOf(node).every(
			({ key, value }) =>
				typeof value === "string" &&
				(info.type === "pairs" || sameKey(key, info.line ?? ""))
		)
	);
}

/** The keys a block can hold under a name of the maker's choice. */
export const anyNamed = (block: string): KeyInfo | null =>
	keyInfo(block, ANY_NAME);

/**
 * What a node is set with: its own control, the block's attribute list, the
 * control of a named entry, or null for one that stays as typed text.
 */
export function controlOf(block: string, node: KvNode): KeyInfo | null {
	const own = node.key === ANY_NAME ? null : keyInfo(block, node.key);
	const info = own ?? anyNamed(block);
	return info && fits(info, node) ? info : null;
}

/** Keys a new block starts with, so its main setting is there to fill in. */
const FIRST_KEYS: Readonly<Record<string, readonly string[]>> = {
	addAttribute: ["Name", "Value"],
	addCond: ["Index"],
	bodygroup: ["Name", "Value"],
	bossPosition: ["X", "Y", "Z"],
	buildingSpawnTemplate: ["Name", "BuildingType"],
	changeAttributes: ["Name"],
	classAddCond: ["Index"],
	clientCommand: ["Name"],
	customWeapon: ["Name", "OriginalItemName"],
	customWeaponModel: ["Slot", "Model"],
	damageAppliesCond: ["Index"],
	disallowUpgrade: ["Upgrade"],
	extendedUpgrade: ["Attribute", "Cap", "Increment", "Cost"],
	extraLoadoutItem: ["Item", "Cost"],
	extraSpawnPoint: ["Name", "TeamNum", "X", "Y", "Z"],
	extraTankPath: ["Name", "Node"],
	fireInput: ["Target", "Action", "Param"],
	fireWeapon: ["Type"],
	flagResetTime: ["Name", "ResetTime"],
	halloweenBossSpawner: ["BossType"],
	interruptAction: ["Target", "Duration"],
	itemColor: ["ItemName", "Red", "Green", "Blue"],
	itemMatch: ["ItemName"],
	itemModel: ["ItemName", "Model"],
	luaScript: ["File"],
	message: ["Name"],
	missionAddCond: ["Index"],
	missionSpawnTemplate: ["Name"],
	playerAddCond: ["Index"],
	playerItemTemplate: ["Name", "ItemSlot"],
	playerShootTemplate: ["Name"],
	playerSpawnTemplate: ["Name"],
	pointTemplateSpawner: ["Name"],
	removeAttribute: ["Name"],
	requiredUpgrade: ["Upgrade", "Level"],
	sentryPosition: ["X", "Y", "Z"],
	sequence: ["Name"],
	shootTemplate: ["Name"],
	soundLoop: ["SoundFile"],
	spawnTemplate: ["Name"],
	spell: ["Type"],
	spray: ["Target"],
	tankModel: ["Default"],
	taunt: ["Name"],
	templateEntity: ["targetname", "origin"],
	voiceCommand: ["Type"],
	waveHalloweenBoss: ["BossType"],
	weaponSwitch: ["Type"],
};

const isNumber = (text: string) =>
	text.trim() !== "" && Number.isFinite(Number(text));

const TEXT_STARTS: Partial<Record<KeyType, string>> = {
	angles: "0 0 0",
	class: "Scout",
	color: "255 255 255",
	flag: "1",
	flag0: "0",
	slot: "primary",
	vector: "0 0 0",
};

function startValue(info: KeyInfo): KvNode["value"] {
	const { block, choices, fallback, min, type } = info;
	switch (type) {
		case "block":
			return blockStart(block ?? "");
		case "choice":
			return choices?.find(({ value }) => value !== fallback)?.value ?? "";
		case "number":
			return isNumber(fallback) ? fallback : `${min ?? 1}`;
		case "output":
			return [
				{ key: "Target", value: "" },
				{ key: "Action", value: "" },
			];
		default:
			return BLOCK_TYPES.has(type) || type === "raw"
				? []
				: (TEXT_STARTS[type] ?? "");
	}
}

function blockStart(block: string): KvNode[] {
	return (FIRST_KEYS[block] ?? []).flatMap((key) => {
		const info = keyInfo(block, key);
		return info ? [startNode(info)] : [];
	});
}

/** A key as it is when it was just picked, turned on or ready to fill in. */
export const startNode = (info: KeyInfo, key = info.key): KvNode => ({
	key,
	value: startValue(info),
});

/** The blocks whose first keys are listed, for the test. */
export const FIRST_KEY_BLOCKS = Object.entries(FIRST_KEYS);

/** The keys a block offers in its search. */
export const pickableKeys = (
	block: string,
	own: ReadonlySet<string>
): KeyInfo[] =>
	blockKeys(block).filter(
		({ key }) => key !== ANY_NAME && !own.has(key.toLowerCase())
	);
