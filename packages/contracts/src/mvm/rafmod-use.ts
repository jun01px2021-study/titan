// What a mission uses that only a server with Rafmod reads (#1618, #919):
// keys in any block, raw squads and templates included, attributes, and the
// values Rafmod adds to a stock key. Each use with the place it stands in.
// It reads the whole catalog, so the server and a page's first load must not
// import it; mission-checks.ts is the small one they use.

import { attributeInfo } from "./catalog/attributes";
import { type KeyInfo, keyInfo } from "./catalog/keys";
import { isKey, type KvNode } from "./keyvalues";
import type { Bot, Mission, Spawner } from "./mission";
import {
	entryWhere,
	type Place,
	spawnWhere,
	type Where,
	waveWhere,
} from "./mission-checks";

/** One use, without its place. */
interface Found {
	/** The icon family of the option. */
	group: string;
	kind: "attribute" | "key" | "value";
	/** What the editor calls the option. */
	label: string;
	/** As the .pop file writes it. */
	name: string;
}

export interface RafmodUse extends Found, Place {
	/** "Wave 2, Spawn 1", "Mission settings"… */
	place: string;
}

/** A template may set up a robot, a squad of a wave or a tank. */
export const TEMPLATE = "template";
export const TEMPLATE_BLOCKS = ["bot", "waveSpawn", "tank"] as const;

/** Blocks the editor has cards for, so the catalog does not list them. */
export const CARD_BLOCKS: ReadonlyMap<string, string> = new Map([
	["mission", "mission"],
	["mob", "mob"],
	["randomchoice", "randomChoice"],
	["squad", "squad"],
	["tank", "tank"],
	["templates", "templates"],
	["tfbot", "bot"],
	["wave", "wave"],
	["wavespawn", "waveSpawn"],
]);

export const childrenOf = (node: KvNode): readonly KvNode[] =>
	typeof node.value === "string" ? [] : node.value;

/** The option of this name; in a template, a stock meaning goes first. */
function infoOf(block: string, key: string): KeyInfo | null {
	if (block !== TEMPLATE) {
		return keyInfo(block, key);
	}
	const infos = TEMPLATE_BLOCKS.map((name) => keyInfo(name, key));
	return (
		infos.find((info) => info && !info.rafmod) ?? infos.find(Boolean) ?? null
	);
}

const foundKey = ({ group, label }: KeyInfo, name: string): Found[] => [
	{ group, kind: "key", label, name },
];

function attributeUse(name: string): Found[] {
	const info = attributeInfo(name);
	return info?.rafmod
		? [{ group: info.group, kind: "attribute", label: info.means, name }]
		: [];
}

/** An item's attributes; other ways to pick the item than by name are Rafmod's. */
const itemAttributeUses = (nodes: readonly KvNode[]): Found[] =>
	nodes
		.filter((node) => !isKey(node, "ItemName"))
		.flatMap((node) => {
			const info = keyInfo("itemAttributes", node.key);
			return info ? foundKey(info, node.key) : attributeUse(node.key);
		});

function valueUse(info: KeyInfo, value: string): Found[] {
	const picked = value.trim().toLowerCase();
	const choice = info.choices?.find(
		(option) => option.rafmod && option.value.toLowerCase() === picked
	);
	return choice
		? [
				{
					group: info.group,
					kind: "value",
					label: `${info.label}: ${choice.label}`,
					name: `${info.key} ${choice.value}`,
				},
			]
		: [];
}

/** The uses inside the block of a stock key. */
function insideUses(info: KeyInfo, nodes: readonly KvNode[]): Found[] {
	switch (info.type) {
		case "attributes":
			return nodes.flatMap((node) => attributeUse(node.key));
		case "block":
			// The parts of an event block have names of the maker's choice.
			return info.block === "events"
				? nodes.flatMap((node) => listUses("event", childrenOf(node)))
				: listUses(info.block ?? "", nodes);
		case "itemAttributes":
			return itemAttributeUses(nodes);
		case "raw":
			// Repeated and random spawns hold a spawner, as a support mission does.
			return listUses("mission", nodes);
		default:
			return [];
	}
}

/** The uses of one key. What a Rafmod key holds is Rafmod's by its name. */
function nodeUses(block: string, node: KvNode): Found[] {
	const nodes = childrenOf(node);
	if (block === "templates") {
		return listUses(TEMPLATE, nodes);
	}
	const info = infoOf(block, node.key);
	if (info?.rafmod) {
		return foundKey(info, node.key);
	}
	if (info) {
		return typeof node.value === "string"
			? valueUse(info, node.value)
			: insideUses(info, nodes);
	}
	const card = CARD_BLOCKS.get(node.key.trim().toLowerCase());
	return card ? listUses(card, nodes) : [];
}

const listUses = (block: string, nodes: readonly KvNode[]): Found[] =>
	nodes.flatMap((node) => nodeUses(block, node));

const botUses = (bot: Bot): Found[] => [
	...listUses("bot", bot.extra),
	...bot.itemAttributes.flatMap((entry) =>
		itemAttributeUses(
			entry.attributes.map(({ name, value }) => ({ key: name, value }))
		)
	),
	...bot.characterAttributes.flatMap((row) => attributeUse(row.name)),
];

function spawnerUses(spawner: Spawner | null): Found[] {
	switch (spawner?.kind) {
		case "bot":
			return botUses(spawner);
		case "raw":
			return nodeUses("waveSpawn", spawner.node);
		case "tank":
			return listUses("tank", spawner.extra);
		default:
			return [];
	}
}

/** Every Rafmod-only use in the mission, in the order of the editor's cards. */
export function rafmodUses(mission: Mission): RafmodUse[] {
	const uses: RafmodUse[] = [];
	const add = ({ name: place, ...ids }: Where, found: readonly Found[]) => {
		uses.push(...found.map((use) => ({ ...use, ...ids, place })));
	};
	add({ name: "Mission settings" }, listUses("schedule", mission.extra));
	for (const node of mission.templates) {
		add({ name: `Template ${node.key}` }, listUses(TEMPLATE, childrenOf(node)));
	}
	for (const [w, wave] of mission.waves.entries()) {
		add(waveWhere(w, wave), listUses("wave", wave.extra));
		for (const spawn of wave.spawns) {
			add(spawnWhere(w, wave, spawn), [
				...spawnerUses(spawn.spawner),
				...listUses("waveSpawn", spawn.extra),
			]);
		}
	}
	for (const [m, entry] of mission.missions.entries()) {
		add(entryWhere(m, entry), [
			...spawnerUses(entry.spawner),
			...listUses("mission", entry.extra),
		]);
	}
	return uses;
}

/** The options behind the uses, each once, in their first order. */
export function rafmodOptions(uses: readonly RafmodUse[]): RafmodUse[] {
	const seen = new Map<string, RafmodUse>();
	for (const use of uses) {
		const id = `${use.kind}:${use.name.toLowerCase()}`;
		if (!seen.has(id)) {
			seen.set(id, use);
		}
	}
	return [...seen.values()];
}
