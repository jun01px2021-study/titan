// The figure that shows a Wardrobe item, on any of the nine classes: what he
// does (packages/tf-stage's clip library) or what circles his head, from the
// same tables as the player's own figure (./wardrobe-acts.ts).

import type {
	WardrobeItem,
	WardrobeKind,
} from "@hype/contracts/wardrobe-catalog";
import type { ClassCatalog, MercSpec } from "@hype/tf-stage";
import { TF_CLASSES, type TfClass } from "@/lib/class-avatar";

import { heldItems, wardrobeWorn } from "./wardrobe-acts";

type Shown = Pick<WardrobeItem, "id" | "kind">;

const wornAlone = ({
	id,
	kind,
}: Shown): Partial<Record<WardrobeKind, string>> => ({
	[kind]: id,
});

/** Whether the figure needs its class's catalog, for the weapon it holds. */
export const wardrobeArmed = (item: Shown, cls: TfClass): boolean =>
	wardrobeWorn(wornAlone(item), cls).armed !== undefined;

/** The classes that can do an item, as the API names them; all without any. */
export function wardrobeClasses(
	classes: readonly string[] | undefined
): readonly TfClass[] {
	const able = TF_CLASSES.filter((cls) => classes?.includes(cls));
	return able.length > 0 ? able : TF_CLASSES;
}

/** The merc in an item's animation, or standing proud under its effect; null
 * for an item that has neither. His hands are empty until `catalog` brings
 * the weapon a TF2 pose is made for. */
export function wardrobeMerc(
	item: Shown,
	cls: TfClass,
	team: "red" | "blu",
	catalog?: ClassCatalog | null
): MercSpec | null {
	const { act, armed, unusual } = wardrobeWorn(wornAlone(item), cls);
	const items = catalog && armed ? heldItems(catalog, cls, armed) : [];
	const held = items.length > 0 ? { items } : {};
	if (act) {
		return { act, cls, team, ...held };
	}
	return unusual ? { cls, pose: "proud", team, unusual, ...held } : null;
}
