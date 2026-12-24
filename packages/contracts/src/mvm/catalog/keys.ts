// Every key a mission file can hold, per kind of block (#1618, #919): the
// stock game's and the ones Rafmod adds, read from the code of the build our
// servers run (20250703). One line per key in the JSON files,
// `type | group | label | means | default | words`. Which file a key stands
// in decides its Rafmod mark. A `block:` type names the block with its keys,
// and after a slash how the key is set when it holds one word instead.

import { attributeInfo } from "./attributes";
import rafmodMap from "./keys.rafmod-map.json";
import rafmodMission from "./keys.rafmod-mission.json";
import rafmodRobot from "./keys.rafmod-robot.json";
import stock from "./keys.stock.json";
import { parts } from "./line";

/** How a key is set. The editor has one control for each. */
export const KEY_TYPES = [
	"angles",
	"attribute",
	"attributes",
	"block",
	"choice",
	"class",
	"color",
	"condition",
	"conditionName",
	"entity",
	"file",
	"flag",
	"flag0",
	"icon",
	"item",
	"itemAttributes",
	"lines",
	"model",
	"number",
	"output",
	"pairs",
	"particle",
	"pointTemplate",
	"raw",
	"robotPreset",
	"several",
	"slot",
	"sound",
	"soundscript",
	"spawnpoint",
	"template",
	"text",
	"vector",
] as const;
export type KeyType = (typeof KEY_TYPES)[number];

export interface KeyChoice {
	label: string;
	/** Whether only Rafmod knows this value of a stock key. */
	rafmod?: boolean;
	value: string;
}

/** The key of a block whose children have names of the maker's choice. */
export const ANY_NAME = "*";
/** The same, for a `{ ... }` where the block has both. */
export const ANY_BLOCK = "*{}";

export interface KeyInfo {
	/**
	 * How a `block` key is set that has one word in place of a block:
	 * `SpawnTemplate gate` says the same as `SpawnTemplate { Name gate }`.
	 */
	alone?: KeyType;
	/** The block of a `block` key, by its name in the catalog. */
	block?: string;
	choices?: readonly KeyChoice[];
	/** What the game does when the key is left out, "" when unknown. */
	fallback: string;
	/** The section and icon family: look, movement, sound… */
	group: string;
	key: string;
	label: string;
	/** The key each line stands under, of a `lines` key. */
	line?: string;
	/** Whether the key may stand more than once. */
	many: boolean;
	max?: number;
	means: string;
	min?: number;
	/** The types of the name and the value, of a `pairs` key. */
	pair?: readonly [name: string, value: string];
	rafmod: boolean;
	step?: number;
	type: KeyType;
	words: string;
}

type Shape = Pick<
	KeyInfo,
	"alone" | "block" | "choices" | "line" | "max" | "min" | "pair" | "step"
>;

const optional = (text: string | undefined) =>
	text ? Number(text) : undefined;

function shapeOf(type: string, detail: string): Shape {
	switch (type) {
		case "block": {
			const [block, alone] = detail.split("/");
			return { alone: alone as KeyType | undefined, block };
		}
		case "choice":
		case "several":
			return {
				choices: detail.split(",").map((choice) => {
					const [value = "", label = value] = choice.split("=");
					return { label, value };
				}),
			};
		case "lines":
			return { line: detail };
		case "number": {
			const [range = "", step] = detail.split("/");
			const [min, max] = range.split("..");
			return { max: optional(max), min: optional(min), step: optional(step) };
		}
		case "pairs": {
			const [name = "text", value = "text"] = detail.split("/");
			return { pair: [name, value] };
		}
		default:
			return {};
	}
}

function read(key: string, line: string, isRafmod: boolean): KeyInfo {
	const [
		typed = "",
		group = "",
		label = "",
		means = "",
		fallback = "",
		words = "",
	] = parts(line);
	const many = typed.endsWith("*");
	const whole = many ? typed.slice(0, -1) : typed;
	const colon = whole.indexOf(":");
	const type = colon < 0 ? whole : whole.slice(0, colon);
	return {
		...shapeOf(type, colon < 0 ? "" : whole.slice(colon + 1)),
		fallback,
		group,
		key,
		label,
		many,
		means,
		rafmod: isRafmod,
		type: type as KeyType,
		words,
	};
}

type Blocks = Readonly<Record<string, Readonly<Record<string, string>>>>;

const STOCK: Blocks = stock;

/** Robot keys Rafmod reads on the robot alone, not in an event setup. */
const ROBOT_ONLY: ReadonlySet<string> = new Set([
	"Action",
	"AddTemplate",
	"DropWeapon",
	"EventChangeAttributesSig",
	"ForceRomeVision",
	"Neutral",
	"NoIdleSound",
	"PreferExtraSlots",
	"PreferNormalSlots",
	"SpawnTemplate",
	"SuppressTimedFetchFlag",
]);

const RAFMOD: Blocks = {
	...rafmodMission,
	...rafmodRobot,
	...rafmodMap,
	event: Object.fromEntries(
		Object.entries(rafmodRobot.bot).filter(([key]) => !ROBOT_ONLY.has(key))
	),
};

const linesOf = (blocks: Blocks, block: string, isRafmod: boolean) =>
	Object.entries(blocks[block] ?? {}).map(([key, line]) =>
		read(key, line, isRafmod)
	);

/** The names of every block with a key list. */
export const KEY_BLOCKS: readonly string[] = [
	...new Set([...Object.keys(STOCK), ...Object.keys(RAFMOD)]),
];

/** A stock key with the values Rafmod adds to its choices. */
function withRafmodChoices(own: KeyInfo, more: KeyInfo | undefined): KeyInfo {
	const known = new Set(own.choices?.map((choice) => choice.value));
	const added = more?.choices?.filter((choice) => !known.has(choice.value));
	return added?.length
		? {
				...own,
				choices: [
					...(own.choices ?? []),
					...added.map((choice) => ({ ...choice, rafmod: true })),
				],
			}
		: own;
}

const BY_BLOCK = new Map(
	KEY_BLOCKS.map((block) => {
		const own = linesOf(STOCK, block, false);
		const rest = new Map(
			linesOf(RAFMOD, block, true).map((info) => [info.key.toLowerCase(), info])
		);
		const merged = own.map((info) => {
			const more = rest.get(info.key.toLowerCase());
			rest.delete(info.key.toLowerCase());
			return withRafmodChoices(info, more);
		});
		return [block, [...merged, ...rest.values()]];
	})
);

/** The keys of a block, the stock ones first. */
export const blockKeys = (block: string): readonly KeyInfo[] =>
	BY_BLOCK.get(block) ?? [];

/** A key of a block, however it is capitalised. */
export function keyInfo(block: string, key: string): KeyInfo | null {
	const name = key.trim().toLowerCase();
	return (
		blockKeys(block).find((info) => info.key.toLowerCase() === name) ?? null
	);
}

/** Whether only Rafmod reads this key; null for one neither list has. */
export const isRafmodKey = (block: string, key: string): boolean | null =>
	keyInfo(block, key)?.rafmod ?? null;

/** Whether only Rafmod reads this attribute. */
export const isRafmodAttribute = (name: string): boolean =>
	attributeInfo(name)?.rafmod ?? false;
