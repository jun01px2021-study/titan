/**
 * TF2 weapon base stat generator:
 * `bun run game:weapon-base-stats <Team Fortress 2/tf folder>` (or set
 * `TF2_DIR`). A weapon kept from MvM is saved with the stats that were set on
 * it alone (TitanFound_ReadStats leaves out what its item number brings along),
 * so the site needs the stats each TF2 weapon has by itself (#1651). This reads
 * them from the game's item schema.
 *
 * Run it after a TF2 update that adds or changes weapons, then commit.
 * `--check` writes nothing and exits 1 when the committed file is out of date.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { readGameText, resolvePrefabs } from "./gen-taunts";
import type { KeyValues } from "./keyvalues";
import { kvBlock, kvString, parseKeyValues } from "./keyvalues";

export const BASE_STATS_PATH =
	"apps/server/src/services/inventory/weapon-base-stats.json";

/** The item slots a weapon can be in. */
const WEAPON_SLOTS = new Set([
	"building",
	"melee",
	"pda",
	"pda2",
	"primary",
	"secondary",
]);
const DIGITS = /^\d+$/u;

/** The shown attributes of the schema: name to index. */
function shownAttributes(schema: KeyValues): Map<string, number> {
	const ids = new Map<string, number>();
	for (const [id, attribute] of Object.entries(kvBlock(schema, "attributes"))) {
		if (typeof attribute !== "object" || !DIGITS.test(id)) {
			continue;
		}
		const name = kvString(attribute, "name");
		if (
			name &&
			kvString(attribute, "hidden") !== "1" &&
			kvString(attribute, "description_string")
		) {
			ids.set(name.toLowerCase(), Number(id));
		}
	}
	return ids;
}

/** One weapon's own stats as "index=value index=value". */
function statsOf(item: KeyValues, ids: Map<string, number>): string {
	const stats = new Map<number, number>();
	for (const block of ["static_attrs", "attributes"]) {
		for (const [name, entry] of Object.entries(kvBlock(item, block))) {
			const id = ids.get(name.toLowerCase());
			const value = Number(
				typeof entry === "string" ? entry : kvString(entry, "value")
			);
			if (id !== undefined && Number.isFinite(value)) {
				stats.set(id, value);
			}
		}
	}
	return [...stats].map(([id, value]) => `${id}=${value}`).join(" ");
}

/** The stats every TF2 weapon has by itself, by item number. */
export function buildBaseStats(itemsGame: KeyValues): Record<string, string> {
	const schema = kvBlock(itemsGame, "items_game");
	const ids = shownAttributes(schema);
	const prefabs = kvBlock(schema, "prefabs");
	const weapons: Record<string, string> = {};
	for (const [index, raw] of Object.entries(kvBlock(schema, "items"))) {
		if (typeof raw !== "object" || !DIGITS.test(index)) {
			continue;
		}
		const item = resolvePrefabs(raw, prefabs);
		if (!WEAPON_SLOTS.has(kvString(item, "item_slot") ?? "")) {
			continue;
		}
		const stats = statsOf(item, ids);
		if (stats !== "") {
			weapons[index] = stats;
		}
	}
	return weapons;
}

function main(): void {
	const args = process.argv.slice(2);
	const tfDir =
		args.find((arg) => !arg.startsWith("--")) ?? process.env.TF2_DIR;
	if (!tfDir) {
		console.error(
			"usage: bun run game:weapon-base-stats <path to Team Fortress 2/tf> [--check]"
		);
		process.exit(2);
	}
	const weapons = buildBaseStats(
		parseKeyValues(readGameText(join(tfDir, "scripts/items/items_game.txt")))
	);
	const text = `${JSON.stringify(weapons, null, "\t")}\n`;
	const target = join(import.meta.dir, "..", "..", BASE_STATS_PATH);
	const summary = `${Object.keys(weapons).length} weapons with stats of their own`;
	if (existsSync(target) && readFileSync(target, "utf8") === text) {
		console.log(`weapon base stats are up to date (${summary})`);
		return;
	}
	if (args.includes("--check")) {
		console.error(
			`out of date: ${BASE_STATS_PATH} (the game has ${summary}): run bun run game:weapon-base-stats`
		);
		process.exit(1);
	}
	writeFileSync(target, text);
	console.log(`wrote ${BASE_STATS_PATH}: ${summary}`);
}

if (import.meta.main) {
	main();
}
