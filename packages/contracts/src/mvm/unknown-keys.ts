// Keys that neither TF2 nor Rafmod reads where they stand (#919): a typing
// slip or a setting in the wrong block. The game skips them without a word, so
// the editor says so. It reads the whole catalog, so the server and a page's
// first load must not import it.

import { ANY_NAME, blockKeys, keyInfo } from "./catalog/keys";
import { near } from "./catalog/search";
import { isKey, type KvNode } from "./keyvalues";
import type { Mission, Spawner } from "./mission";
import {
	type Check,
	checkAt,
	entryWhere,
	extras,
	SETTINGS,
	spawnWhere,
	type Where,
} from "./mission-checks";
import {
	CARD_BLOCKS,
	childrenOf,
	TEMPLATE,
	TEMPLATE_BLOCKS,
} from "./rafmod-use";

/** The blocks the editor has cards for, as a mission file writes them. */
const CARD_NAMES = [
	"Mission",
	"Mob",
	"RandomChoice",
	"Squad",
	"Tank",
	"Templates",
	"TFBot",
	"Wave",
	"WaveSpawn",
] as const;

/** The lists of the catalog that a block reads its keys from. */
const listsOf = (block: string): readonly string[] =>
	block === TEMPLATE ? TEMPLATE_BLOCKS : [block];

const readsAnyName = (block: string) =>
	listsOf(block).some(
		(name) => blockKeys(name).length === 0 || keyInfo(name, ANY_NAME)
	);

/** A robot's flags have a field of their own, so the catalog has no such key. */
const isFlags = (block: string, node: KvNode) =>
	(block === TEMPLATE || block === "bot") && isKey(node, "Attributes");

const isKnown = (block: string, node: KvNode) =>
	isFlags(block, node) ||
	listsOf(block).some((name) => keyInfo(name, node.key) !== null);

/** Slips of one letter in a short key, of two in a long one. */
const SHORTEST = 4;
const LONG = 7;

/** The key that was likely meant; null when none is close. */
function meant(block: string, key: string): string | null {
	const name = key.trim().toLowerCase();
	const known = [
		...listsOf(block).flatMap((list) => blockKeys(list)),
		...CARD_NAMES.map((card) => ({ key: card })),
	].map((info) => info.key);
	const within = (most: number) =>
		known.find((other) => near(name, other.toLowerCase(), most)) ?? null;
	if (name.length < SHORTEST) {
		return null;
	}
	return within(1) ?? (name.length < LONG ? null : within(2));
}

interface Stray {
	key: string;
	meant: string | null;
}

/** The unknown keys of a block and of the squads, robots and tanks in it. */
function strays(block: string, nodes: readonly KvNode[]): Stray[] {
	if (block === "templates") {
		return nodes.flatMap((node) => strays(TEMPLATE, childrenOf(node)));
	}
	const anyName = readsAnyName(block);
	return nodes.flatMap((node) => {
		const card = CARD_BLOCKS.get(node.key.trim().toLowerCase());
		if (card) {
			return strays(card, childrenOf(node));
		}
		return anyName || isKnown(block, node)
			? []
			: [{ key: node.key, meant: meant(block, node.key) }];
	});
}

/** The checks for what one place holds, each key once. */
function checksFor(
	where: Where,
	found: readonly Stray[],
	inside = ""
): Check[] {
	const once = new Map(found.map((stray) => [stray.key.toLowerCase(), stray]));
	return [...once.values()].map(({ key, meant: other }) => {
		const hint = other ? `. Did you mean ${other}?` : "";
		return checkAt(
			where,
			"warning",
			`${inside}${key} is not a setting TF2 or Rafmod has here, so it does nothing${hint}`,
			{ field: "extra", key }
		);
	});
}

const groupStrays = (spawner: Spawner | null): Stray[] =>
	spawner?.kind === "raw" ? strays("waveSpawn", [spawner.node]) : [];

/** A warning for every key of the mission that nothing reads. */
export function unknownKeyChecks(mission: Mission): Check[] {
	const checks = extras(mission).flatMap(({ extra, kind, where }) =>
		checksFor(where, strays(kind, extra))
	);
	for (const node of mission.templates) {
		checks.push(
			...checksFor(
				SETTINGS,
				strays(TEMPLATE, childrenOf(node)),
				`in template ${node.key}, `
			)
		);
	}
	for (const [w, wave] of mission.waves.entries()) {
		for (const spawn of wave.spawns) {
			checks.push(
				...checksFor(spawnWhere(w, wave, spawn), groupStrays(spawn.spawner))
			);
		}
	}
	for (const [m, entry] of mission.missions.entries()) {
		checks.push(...checksFor(entryWhere(m, entry), groupStrays(entry.spawner)));
	}
	return checks;
}

const placeOf = ({ entryId, key, spawnId, waveId }: Check) =>
	[waveId, spawnId, entryId, key?.toLowerCase()].join(":");

/**
 * The mission's checks with those for unknown keys. A key that nothing reads
 * does not need Rafmod either, so that hint makes way for it.
 */
export function withUnknownKeys(
	mission: Mission,
	checks: readonly Check[]
): Check[] {
	const unknown = unknownKeyChecks(mission);
	const places = new Set(unknown.map(placeOf));
	return [
		...checks.filter((check) => !(check.key && places.has(placeOf(check)))),
		...unknown,
	];
}
