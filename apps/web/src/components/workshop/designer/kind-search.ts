/**
 * The type picker's list: the designer's kinds in the groups of the shared
 * item type list (`@hype/contracts/item-types`), narrowed by what the player
 * typed. Pure: tested in `kind-search.test.ts`.
 */
import {
	designerKindsInGroup,
	ITEM_TYPE_GROUPS,
	type ItemTypeGroupId,
} from "@hype/contracts/item-types";
import type { DesignerKind } from "@hype/contracts/workshop-designer";

export interface KindGroupView {
	id: ItemTypeGroupId;
	kinds: DesignerKind[];
	label: string;
}

const SPACES = /\s+/;

/** Every word of the search is somewhere in the kind's name or description. */
function matches(kind: DesignerKind, words: readonly string[]): boolean {
	const text = `${kind.label} ${kind.itemType} ${kind.blurb}`.toLowerCase();
	return words.every((word) => text.includes(word));
}

/** The groups that have a match, in the picker's order. */
export function kindGroups(search = ""): KindGroupView[] {
	const words = search.toLowerCase().split(SPACES).filter(Boolean);
	return ITEM_TYPE_GROUPS.map((group) => ({
		id: group.id,
		kinds: designerKindsInGroup(group.id).filter((kind) =>
			matches(kind, words)
		),
		label: group.label,
	})).filter((group) => group.kinds.length > 0);
}
