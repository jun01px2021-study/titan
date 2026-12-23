/**
 * Items the old site's texts name (#1429). Its editor wrote `!item` and the
 * item's name to the end of the line ("!item Inflatable Head"), not an id.
 * Here such a name becomes the item's id where the catalog has one item of
 * that name, so `linkItems` draws it as a card like every other item. A name
 * nobody can place stays as typed, and legacy-repair.ts shows it in bold.
 */
import { plainText } from "@hype/contracts/colour-codes";

import { type CatalogItem, storeCatalog } from "../inventory/catalog-cache";
import { LEGACY_ITEM_NAME_RE } from "./legacy-repair";

/** The id each item name in a text stands for, by `keyOf` the name. */
export type LegacyItemNames = ReadonlyMap<string, string>;

export const NO_LEGACY_ITEM_NAMES: LegacyItemNames = new Map();

/** Inline and fenced code: items there are text. */
const CODE_SPLIT_RE = /(```[\s\S]*?```|`[^`\n]*`)/u;
/** "Battle Cry: BPM": what comes after the kind of item is a name too. */
const KIND_RE = /: | - /gu;

const keyOf = (name: string): string => plainText(name).trim().toLowerCase();

/** Rewrites each `!item <name>` outside code; null keeps it as written. */
const mapItemNames = (
	text: string,
	replace: (name: string) => string | null
): string =>
	text
		.split(CODE_SPLIT_RE)
		.map((part, index) =>
			index % 2 === 1
				? part
				: part.replace(
						LEGACY_ITEM_NAME_RE,
						(all: string, lead: string, name: string) => {
							const next = replace(name);
							return next === null ? all : `${lead}${next}`;
						}
					)
		)
		.join("");

/** The name without its kind, once for each place a kind may end. */
const shortNames = (key: string): string[] =>
	[...key.matchAll(KIND_RE)].map((m) => key.slice(m.index + m[0].length));

/** Its number on the old site; items made since come after those. */
const oldNumber = ({ legacyId }: CatalogItem): number =>
	typeof legacyId === "number" ? legacyId : Number.POSITIVE_INFINITY;

/** Of items that share one name, the oldest (the one the old site had). */
const older = (a: CatalogItem | undefined, b: CatalogItem): CatalogItem =>
	a && oldNumber(a) <= oldNumber(b) ? a : b;

/** The items the old texts name. Nothing is read when no text names one. */
export async function lookupLegacyItemNames(
	texts: readonly string[]
): Promise<LegacyItemNames> {
	const wanted = new Set<string>();
	for (const text of texts) {
		mapItemNames(text, (name) => {
			wanted.add(keyOf(name));
			return null;
		});
	}
	wanted.delete("");
	if (wanted.size === 0) {
		return NO_LEGACY_ITEM_NAMES;
	}
	const catalog = await storeCatalog();
	const full = new Map<string, CatalogItem>();
	/** By short name, then by full name: two full names make it unclear. */
	const short = new Map<string, Map<string, CatalogItem>>();
	for (const item of catalog.values()) {
		const key = keyOf(item.name);
		if (wanted.has(key)) {
			full.set(key, older(full.get(key), item));
		}
		for (const name of shortNames(key)) {
			if (wanted.has(name)) {
				const found = short.get(name) ?? new Map<string, CatalogItem>();
				short.set(name, found.set(key, older(found.get(key), item)));
			}
		}
	}
	const names = new Map<string, string>();
	for (const name of wanted) {
		const others = [...(short.get(name)?.values() ?? [])];
		const item = full.get(name) ?? (others[1] ? undefined : others[0]);
		if (item) {
			names.set(name, item.id);
		}
	}
	return names;
}

/** `!item <name>` → `!item <id>` for each name that was found. */
export function numberLegacyItems(
	text: string,
	names: LegacyItemNames
): string {
	if (names.size === 0) {
		return text;
	}
	return mapItemNames(text, (name) => {
		const id = names.get(keyOf(name));
		return id ? `!item ${id}` : null;
	});
}
