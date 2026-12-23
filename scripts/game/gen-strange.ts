/**
 * Strange display table generator: `bun run game:strange <Team Fortress 2/tf folder>`
 * (or set `TF2_DIR`). Reads the game's item schema and English names and writes
 * `achievement_strange/strange_data.sp`: what each strange counter counts, the
 * rank names with the count where each ends, and the name of every weapon
 * (titantf/titan#1754).
 *
 * Run it after a TF2 update that adds weapons or strange parts, then commit.
 * `--check` writes nothing and exits 1 when the committed table is out of date.
 *
 * The rule of the game (`GetLevelBlock` of its item schema): the levels of a
 * list go up, and an item has the first one whose score is above its count. The
 * last level has no end.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { englishTokens, readGameText, resolvePrefabs } from "./gen-taunts";
import type { KeyValues } from "./keyvalues";
import { kvBlock, kvString, parseKeyValues } from "./keyvalues";

export const STRANGE_DATA_PATH =
	"game/server/plugins/achievement_strange/strange_data.sp";

/** The list of a counter that names none of its own. */
const DEFAULT_LIST = "KillEaterRank";
/** Lists whose English names go by another token than the list itself. */
const RANK_TOKENS: Readonly<Record<string, string>> = {
	KillEater_RobotsKilledRank: "KillEater_RobotKillsRank",
};
const WEAPON_SLOTS = new Set([
	"building",
	"melee",
	"pda",
	"pda2",
	"primary",
	"secondary",
]);
/** Crafting tokens stand in a weapon slot, but are not weapons. */
const TOKEN_CLASS = "slot_token";
const SCORE_TYPE = "kill eater score type";
/** `item_name` holds a localisation token with a leading `#`. */
const TOKEN_MARK = /^#/u;
const PER_LINE = 10;
const LINE_WIDTH = 110;

export interface StrangeType {
	id: number;
	/** Index into the rank lists. */
	list: number;
	/** What it counts, such as "Kills". */
	name: string;
}

export interface StrangeRank {
	name: string;
	/** The count that ends this rank. */
	score: number;
}

export interface StrangeWeapon {
	/** Item definition index. */
	id: number;
	name: string;
	/** The id of the counter's type, 0 for kills. */
	type: number;
}

export interface StrangeData {
	lists: { key: string; ranks: StrangeRank[] }[];
	types: StrangeType[];
	weapons: StrangeWeapon[];
}

type Tokens = Map<string, string>;

function numbered(block: KeyValues): [number, KeyValues][] {
	const found: [number, KeyValues][] = [];
	for (const [key, value] of Object.entries(block)) {
		const id = Number(key);
		if (typeof value === "object" && Number.isInteger(id)) {
			found.push([id, value]);
		}
	}
	return found.sort(([a], [b]) => a - b);
}

function english(tokens: Tokens, token: string): string {
	const text = tokens.get(token.replace(TOKEN_MARK, "").toLowerCase());
	if (!text) {
		throw new Error(`no English name for ${token || "(none)"}`);
	}
	return text;
}

function ranksOf(levels: KeyValues, key: string, tokens: Tokens) {
	const prefix = RANK_TOKENS[key] ?? key;
	const ranks = numbered(kvBlock(levels, key)).map(([level, row]) => ({
		name: english(tokens, `${prefix}${level}`),
		score: Number(kvString(row, "score")),
	}));
	// Two levels may end at the same score: the last one of a list has no end.
	const rising = ranks.every(
		({ score }, at) => score >= (ranks[at - 1]?.score ?? -1)
	);
	if (ranks.length === 0 || !rising) {
		throw new Error(`rank list ${key}: empty, or its scores go down`);
	}
	return { key, ranks };
}

/** The counter a weapon starts with; kills unless its item says another one. */
function scoreTypeOf(item: KeyValues): number {
	for (const block of ["attributes", "static_attrs"]) {
		const row = kvBlock(item, block)[SCORE_TYPE];
		const value = typeof row === "object" ? kvString(row, "value") : row;
		if (value) {
			return Number(value);
		}
	}
	return 0;
}

function weaponsOf(root: KeyValues, tokens: Tokens): StrangeWeapon[] {
	const prefabs = kvBlock(root, "prefabs");
	const weapons: StrangeWeapon[] = [];
	for (const [id, raw] of numbered(kvBlock(root, "items"))) {
		const item = resolvePrefabs(raw, prefabs);
		if (
			WEAPON_SLOTS.has(kvString(item, "item_slot") ?? "") &&
			kvString(item, "item_class") !== TOKEN_CLASS
		) {
			weapons.push({
				id,
				name: english(tokens, kvString(item, "item_name") ?? ""),
				type: scoreTypeOf(item),
			});
		}
	}
	return weapons;
}

export function collectStrange(
	itemsGame: KeyValues,
	tokens: Tokens
): StrangeData {
	const root = kvBlock(itemsGame, "items_game");
	const levels = kvBlock(root, "item_levels");
	const lists = [ranksOf(levels, DEFAULT_LIST, tokens)];
	const types: StrangeType[] = [];
	for (const [id, row] of numbered(kvBlock(root, "kill_eater_score_types"))) {
		const name = tokens.get((kvString(row, "type_name") ?? "").toLowerCase());
		if (!name) {
			// The game itself has no words for it, so nothing can show it.
			continue;
		}
		const key = kvString(row, "level_data") ?? DEFAULT_LIST;
		let list = lists.findIndex((entry) => entry.key === key);
		if (list === -1) {
			list = lists.push(ranksOf(levels, key, tokens)) - 1;
		}
		types.push({ id, list, name });
	}
	const weapons = weaponsOf(root, tokens);
	const known = new Set(types.map(({ id }) => id));
	const lost = weapons.find(({ type }) => !known.has(type));
	if (types.length === 0 || weapons.length === 0 || lost) {
		throw new Error(
			lost
				? `weapon ${lost.id}: unknown counter ${lost.type}`
				: "the item schema holds no strange counters or no weapons"
		);
	}
	return { lists, types, weapons };
}

const spString = (text: string) =>
	`"${text.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;

function numbers(name: string, values: number[]): string {
	const rows: string[] = [];
	for (let at = 0; at < values.length; at += PER_LINE) {
		rows.push(`\t${values.slice(at, at + PER_LINE).join(", ")}`);
	}
	return `int ${name}[] =\n{\n${rows.join(",\n")}\n};\n`;
}

/** As many names on a line as fit, so the table stays a readable length. */
function strings(name: string, values: string[]): string {
	const rows: string[] = [];
	for (const value of values.map(spString)) {
		const row = rows.at(-1);
		if (row && row.length + value.length < LINE_WIDTH) {
			rows[rows.length - 1] = `${row}, ${value}`;
		} else {
			rows.push(value);
		}
	}
	return `char ${name}[][] =\n{\n${rows.map((row) => `\t${row}`).join(",\n")}\n};\n`;
}

/** The whole `strange_data.sp`. */
export function renderStrange({ lists, types, weapons }: StrangeData): string {
	const ranks = lists.flatMap((list) => list.ranks);
	const starts = lists.map((_, at) =>
		lists.slice(0, at).reduce((sum, list) => sum + list.ranks.length, 0)
	);
	return [
		`// achievement_strange: the counters, ranks and weapon names of the strange display
// (titantf/titan#1754), from the game's item schema. Read by strange_pure.sp.
//
// GENERATED by \`bun run game:strange <Team Fortress 2/tf folder>\`
// (scripts/game/gen-strange.ts). Do not edit by hand: run it again after a TF2
// update that adds weapons or strange parts.
`,
		"// What a strange counter counts: its id in the game, the rank list it goes by, its name.",
		numbers(
			"g_iStrangeTypeIds",
			types.map(({ id }) => id)
		),
		numbers(
			"g_iStrangeTypeLists",
			types.map(({ list }) => list)
		),
		strings(
			"g_sStrangeTypeNames",
			types.map(({ name }) => name)
		),
		`// The rank lists one after the other (${lists.map(({ key }) => key).join(", ")}):
// where each starts, with the end of the last one; the count that ends each rank; its name.`,
		numbers("g_iStrangeListStart", [...starts, ranks.length]),
		numbers(
			"g_iStrangeRankEnds",
			ranks.map(({ score }) => score)
		),
		strings(
			"g_sStrangeRankNames",
			ranks.map(({ name }) => name)
		),
		"// Every weapon: item definition index (going up), the counter it starts with, its name.",
		numbers(
			"g_iStrangeWeaponIds",
			weapons.map(({ id }) => id)
		),
		numbers(
			"g_iStrangeWeaponTypes",
			weapons.map(({ type }) => type)
		),
		strings(
			"g_sStrangeWeaponNames",
			weapons.map(({ name }) => name)
		),
	].join("\n");
}

function readStrange(tfDir: string): StrangeData {
	const paths = ["scripts/items/items_game.txt", "resource/tf_english.txt"].map(
		(path) => join(tfDir, path)
	);
	const [itemsGame = "", names = ""] = paths.map((path) => {
		if (!existsSync(path)) {
			throw new Error(`not found: ${path}`);
		}
		return readGameText(path);
	});
	return collectStrange(
		parseKeyValues(itemsGame),
		englishTokens(parseKeyValues(names))
	);
}

function main(): void {
	const args = process.argv.slice(2);
	const tfDir =
		args.find((arg) => !arg.startsWith("--")) ?? process.env.TF2_DIR;
	if (!tfDir) {
		console.error(
			"usage: bun run game:strange <path to Team Fortress 2/tf> [--check]"
		);
		process.exit(2);
	}
	const data = readStrange(tfDir);
	const text = renderStrange(data);
	const target = join(import.meta.dir, "..", "..", STRANGE_DATA_PATH);
	const size = `${data.weapons.length} weapons, ${data.types.length} counters`;
	if (existsSync(target) && readFileSync(target, "utf8") === text) {
		console.log(`strange display is up to date (${size})`);
		return;
	}
	if (args.includes("--check")) {
		console.error(
			`strange display is out of date (the game has ${size}): run bun run game:strange`
		);
		process.exit(1);
	}
	writeFileSync(target, text);
	console.log(`wrote ${STRANGE_DATA_PATH} (${size})`);
}

if (import.meta.main) {
	main();
}
