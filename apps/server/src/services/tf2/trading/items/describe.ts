// Checks a client-sent item spec against the catalog and gives it the name,
// icon and classes the board shows. Specs from a Steam backpack do not come
// through here; the backpack reader describes those from Steam's own data.

import { skinProblems, wearsOf } from "@hype/contracts/tf2-items/look";
import { WEAR_NAMES } from "@hype/contracts/tf2-items/skin";
import type { ItemSpec } from "@hype/contracts/tf2-trading/item-spec";
import {
	type CatalogItem,
	type CatalogKind,
	canHaveEffect,
	type DescribedItem,
	effectKindOf,
} from "@hype/contracts/tf2-trading/items";
import { paintById } from "@hype/contracts/tf2-trading/paints";

import { itemFace } from "../../catalog/item-face";
import { Tf2CatalogUnavailable } from "../../catalog/json-source";
import type { Catalog } from "../catalog/catalog";
import { invalidInput } from "../errors";

const SKINNED_KINDS: ReadonlySet<CatalogKind> = new Set(["weapon", "warpaint"]);

/**
 * The spec with an older skin as its weapon and skin, and with a war paint's
 * one skin filled in, so the same item is always written the same way.
 */
function normalLook(catalog: Catalog, spec: ItemSpec): ItemSpec {
	const legacy = catalog.legacySkin(spec.defindex);
	if (legacy) {
		return {
			...spec,
			defindex: legacy.weapon,
			skin: spec.skin ?? legacy.skin,
		};
	}
	const [only, more] =
		spec.skin === undefined &&
		catalog.item(spec.defindex)?.kind === "warpaint"
			? (catalog.skins(spec.defindex) ?? [])
			: [];
	return only && !more ? { ...spec, skin: only.id } : spec;
}

/** What is wrong with the skin and wear; undefined when nothing is. */
function skinProblem(
	catalog: Catalog,
	item: CatalogItem,
	{ skin, wear }: ItemSpec
): string | undefined {
	if (skin === undefined && wear === undefined) {
		return;
	}
	if (!SKINNED_KINDS.has(item.kind)) {
		return `${item.name} cannot have a skin or a wear`;
	}
	const skins = catalog.skins(item.defindex);
	if (!skins) {
		throw new Tf2CatalogUnavailable("The list of skins cannot be read");
	}
	if (skin !== undefined) {
		return skinProblems({ skin, wear }, skins)[0]?.message;
	}
	// A wear without a skin: any skin of the item in that wear.
	return wear === undefined || wearsOf(skins, undefined).includes(wear)
		? undefined
		: `${item.name} doesn't come in ${WEAR_NAMES[wear]}`;
}

/** What is wrong with the unusual effect; undefined when nothing is. */
function effectProblem(
	catalog: Catalog,
	item: CatalogItem,
	{ effect, quality }: ItemSpec
): string | undefined {
	if (effect === undefined) {
		return;
	}
	const name = catalog.effectName(effect);
	if (!name) {
		return `Unknown unusual effect ${effect}`;
	}
	// TF2 gives effects to skinned weapons only.
	const neverSkinned =
		SKINNED_KINDS.has(item.kind) && catalog.skins(item.defindex)?.length === 0;
	if (
		neverSkinned ||
		catalog.effectKind(effect) !== effectKindOf(item.kind)
	) {
		return `${item.name} cannot have ${name}`;
	}
	return canHaveEffect(item.kind, quality)
		? undefined
		: "Only unusual items have an unusual effect";
}

/** What is wrong with the paint; undefined when nothing is. */
function paintProblem(
	item: CatalogItem,
	{ paint }: ItemSpec
): string | undefined {
	if (paint === undefined) {
		return;
	}
	if (!paintById(paint)) {
		return `Unknown paint ${paint}`;
	}
	return item.kind === "cosmetic"
		? undefined
		: `${item.name} cannot be painted`;
}

/** What is wrong with the weapon attributes; undefined when nothing is. */
function weaponProblem(item: CatalogItem, spec: ItemSpec): string | undefined {
	return (spec.killstreak || spec.australium || spec.festivized) &&
		item.kind !== "weapon"
		? `${item.name} is not a weapon; killstreak, australium and festivized are weapon attributes`
		: undefined;
}

/**
 * The spec with its catalog name, icon and classes. Throws a 400 naming
 * `path` (the field the spec came from) when the catalog does not know the
 * item or the attributes do not fit it.
 */
export function describeSpec(
	catalog: Catalog,
	given: ItemSpec,
	path = "spec"
): DescribedItem {
	const spec = normalLook(catalog, given);
	const item = catalog.item(spec.defindex);
	if (!item) {
		throw invalidInput(
			`No item with defindex ${spec.defindex} in the catalog`,
			path
		);
	}
	const problem =
		skinProblem(catalog, item, spec) ??
		effectProblem(catalog, item, spec) ??
		paintProblem(item, spec) ??
		weaponProblem(item, spec);
	if (problem) {
		throw invalidInput(problem, path);
	}
	return { classes: item.classes, ...itemFace(catalog, item, spec), spec };
}
