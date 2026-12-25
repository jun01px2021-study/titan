// The name of a copy as the game prints it: the one its owner wrote, the rank of
// a Strange copy, its Unusual effect and the Shiny mark. The backpack list and
// the inspect panel (./reads.ts) both ask here, so they never differ.
import { namedOr } from "@hype/contracts/item-tags";
import { shinyName } from "@hype/contracts/shiny";
import { strangePrefix } from "@hype/contracts/strange";
import {
	unusualEffect,
	unusualView,
} from "@hype/contracts/unusual-effect-list";
import { unusualName } from "@hype/contracts/unusual-effects";
import { InventoryItemModel } from "@hype/db";

import { rolledName } from "../../inventory/copy-marks";
import type { NamedCopy } from "../../inventory/own-rows";
import type { ObjectId } from "../core/types";
import type { itemFields } from "./common";

/** The Unusual effect of a taunt's copies as the game plays it: the particle system (#1727). */
export function tauntSystemOf(id: unknown): { tauntSystem?: string } {
	const effect = unusualEffect(id);
	return effect?.kind === "taunt" ? { tauntSystem: effect.system } : {};
}

/**
 * The item of an Unusual copy says so in its name, as the menu prints it
 * (#1724): "Unusual Title: Boss (Burning Flames)", and names its effect in
 * `unusual`. The rarity stays as it is: the plugin filters by it. A Shiny copy
 * (#313) has the word in front.
 */
export function withEffect(
	fields: ReturnType<typeof itemFields>,
	copy: { shiny?: boolean | null; unusual?: number | null }
) {
	const effect = unusualView(copy.unusual);
	return effect
		? {
				...fields,
				name: shinyName(
					copy.shiny,
					`${unusualName(effect, fields.name)} (${effect.name})`
				),
				unusual: effect.name,
			}
		: { ...fields, name: shinyName(copy.shiny, fields.name) };
}

/**
 * The item under the name of its copy: the one its owner wrote (#1358), or the
 * rank of a Strange copy before its own, "Face-Melting Party Hat" (#316).
 */
export function namedCopy(
	fields: ReturnType<typeof itemFields>,
	copy: NamedCopy
) {
	const customName = copy.customName?.text;
	const name = namedOr(rolledName(copy.weapon) ?? fields.name, customName);
	const named = withEffect({ ...fields, name }, copy);
	return {
		...named,
		name: `${strangePrefix(copy.strange, customName)}${named.name}`,
	};
}

/** The copies with a row of their own, by id: what their names are read from. */
export async function ownCopies(
	ids: ObjectId[]
): Promise<Map<string, NamedCopy>> {
	if (ids.length === 0) {
		return new Map();
	}
	const copies = await InventoryItemModel.find(
		{ _id: { $in: ids } },
		{ customName: 1, shiny: 1, strange: 1, unusual: 1, weapon: 1 }
	).lean<(NamedCopy & { _id: ObjectId })[]>();
	return new Map(copies.map((copy) => [String(copy._id), copy]));
}
