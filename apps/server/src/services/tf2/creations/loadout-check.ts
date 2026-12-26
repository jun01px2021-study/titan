// Loadout rules that need the TF2 item data: every item exists for the class
// and sits in its own slot, a taunt is one the class has, and a skin and wear
// are ones the item can have. An unusual effect only has to be one TF2 has for
// that kind of item: Titan's servers show any hat effect on any cosmetic, any
// weapon effect on any weapon (#1726). A Titan taunt (#2014) is one of our own
// list and has the effect of the player's copy. The rules that need no item
// data (one item per slot, three cosmetics, each item once) are in the
// contract. The item data comes through the server's one TF2 file source
// (../catalog); when a file an item needs cannot be read the check fails with
// 503 TF2_CATALOG_UNAVAILABLE and nothing is saved unchecked. A loadout with
// no skin, taunt or effect needs only the class's item list.
//
// Styles are not checked against the item data: the files list only the
// styles that change an item's model or hide part of the body, so they cannot
// say which styles exist. The contract bounds the number.

import { titanTauntOf } from "@hype/contracts/taunts";
import type { Issue } from "@hype/contracts/tf2-creations/common";
import type { Loadout } from "@hype/contracts/tf2-creations/loadout";
import { spellProblem } from "@hype/contracts/tf2-creations/spells";
import {
	effectsOfKind,
	type LookItemKind,
	skinProblems,
	skinsOf,
} from "@hype/contracts/tf2-items/look";

import type { ClassItems } from "../catalog/class-items";
import { Tf2CatalogUnavailable } from "../catalog/json-source";
import type { LookData } from "./look-data";
import { titanTauntSlug } from "./titan-taunts";

type LoadoutPayload = Loadout["Payload"];
type LoadoutItem = LoadoutPayload["items"][number];

export interface LoadoutItemData {
	catalog: ClassItems;
	looks: LookData;
}

function kindOf(slot: LoadoutItem["slot"]): LookItemKind {
	return slot === "cosmetic" || slot === "taunt" ? slot : "weapon";
}

/** What is wrong with the item itself; null when nothing is. */
async function itemIssue(
	{ catalog, looks }: LoadoutItemData,
	tfClass: LoadoutPayload["class"],
	{ defindex, slot }: LoadoutItem
): Promise<{ field: "defindex" | "slot"; message: string } | null> {
	if (slot === "taunt") {
		const taunt =
			titanTauntOf(defindex) ?? (await looks.taunts()).items[String(defindex)];
		return taunt?.classes.includes(tfClass)
			? null
			: {
					field: "defindex",
					message: `Item ${defindex} is not a ${tfClass} taunt`,
				};
	}
	const known = await catalog.item(tfClass, defindex);
	if (!known) {
		return {
			field: "defindex",
			message: `Item ${defindex} is not in the ${tfClass} catalog`,
		};
	}
	return known.slot === slot
		? null
		: { field: "slot", message: `This item goes in the ${known.slot} slot` };
}

/** Whether TF2 has the unusual effect for this kind of item. A hat's effect is
 * looked up among all of TF2's effects while the list per kind is not there. */
async function hasEffect(
	{ catalog, looks }: LoadoutItemData,
	kind: LookItemKind,
	effect: number
): Promise<boolean> {
	try {
		const unusuals = await looks.unusuals();
		return effectsOfKind(unusuals, kind).some(({ id }) => id === effect);
	} catch (error) {
		if (kind === "cosmetic" && error instanceof Tf2CatalogUnavailable) {
			return (await catalog.effectName(effect)) !== undefined;
		}
		throw error;
	}
}

/** What is wrong with the unusual effect of an item; null when nothing is. */
async function effectProblem(
	data: LoadoutItemData,
	item: LoadoutItem
): Promise<string | null> {
	const { slot, unusual } = item;
	if (unusual === undefined) {
		return null;
	}
	if (titanTauntSlug(item)) {
		return "A Titan taunt has the effect of your own copy";
	}
	const kind = kindOf(slot);
	if (await hasEffect(data, kind, unusual)) {
		return null;
	}
	return kind === "cosmetic"
		? `There is no unusual effect ${unusual}`
		: `This ${kind} can't have unusual effect ${unusual}`;
}

async function checkItem(
	data: LoadoutItemData,
	payload: LoadoutPayload,
	item: LoadoutItem,
	path: string
): Promise<Issue[]> {
	const at = (field: string) => `${path}.${field}`;
	const { defindex, skin, unusual, wear } = item;
	const wrong = await itemIssue(data, payload.class, item);
	if (wrong?.field === "defindex") {
		return [{ message: wrong.message, path: at(wrong.field) }];
	}
	const issues: Issue[] = wrong
		? [{ message: wrong.message, path: at(wrong.field) }]
		: [];
	const spells = spellProblem(payload.class, item.slot, item.spells ?? []);
	if (spells) {
		issues.push({ message: spells, path: at("spells") });
	}
	const looked = [skin, unusual, wear].some((value) => value !== undefined);
	if (!looked) {
		return issues;
	}
	const kind = kindOf(item.slot);
	if (skin !== undefined || wear !== undefined) {
		const skins =
			kind === "weapon"
				? skinsOf(await data.looks.skins(), { defindex, kind })
				: [];
		for (const { field, message } of skinProblems({ skin, wear }, skins)) {
			issues.push({ message, path: at(field) });
		}
	}
	const effect = await effectProblem(data, item);
	if (effect) {
		issues.push({ message: effect, path: at("unusual") });
	}
	return issues;
}

/** Every catalog problem in the loadout, with paths relative to the payload. */
export async function checkLoadoutAgainstCatalog(
	data: LoadoutItemData,
	payload: LoadoutPayload
): Promise<Issue[]> {
	const worn = payload.items.map(
		(item, index) => [item, `items.${index}`] as const
	);
	// What a random slot picks from follows the same rules (#2285).
	const selected = (payload.random ?? []).flatMap(({ items }, at) =>
		items.map((item, index) => [item, `random.${at}.items.${index}`] as const)
	);
	const perItem = await Promise.all(
		[...worn, ...selected].map(([item, path]) =>
			checkItem(data, payload, item, path)
		)
	);
	return perItem.flat();
}
