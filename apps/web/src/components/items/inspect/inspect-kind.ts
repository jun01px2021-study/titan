// What the Inspect button opens for an item (#2037). Pure (no React), so every
// kind is tested on its own (inspect-kind.test.ts). An item that only has a
// flat picture gets no Inspect button: nothing ever opens empty.
import { isPetType } from "@hype/contracts/pets";

import { petModelOf } from "@/components/pets/pet-model";

import {
	type ItemPreviewKind,
	itemPreviewKind,
} from "../preview/item-preview-kind";
import type { PreviewItem } from "../preview/preview-data";

/** The previews that are a 3D model to turn. */
const MODEL_KINDS: ReadonlySet<ItemPreviewKind> = new Set([
	"back",
	"hat",
	"model",
	"taunt",
	"weapon",
]);

/** The previews that show or move without a model to turn. */
const MOVING_KINDS: ReadonlySet<ItemPreviewKind> = new Set([
	"afk",
	"chat",
	"effect",
	"emote",
	"site",
	"title",
	"trail",
	"unusual",
]);

/**
 * A medal's `function` starts with this. Not medalIdOfFunction: the popover is
 * on every page, and that module brings every medal.
 */
const MEDAL_FUNCTION = "medal:";

/**
 * - `head`: a bounty head's own model.
 * - `medal`: the medal view of the profiles (#1546).
 * - `model`: the item's own 3D preview, a pet's own model or a TF2 item on its
 *   class, to turn and zoom.
 * - `moving`: the item's preview, large.
 */
export type InspectKind = "head" | "medal" | "model" | "moving";

/** A pet of the catalog, which is no copy: it shows how its species looks. A
 * copy without its looks stays a picture. */
const isPetKind = ({ pet, serial, type }: PreviewItem): boolean =>
	isPetType(type) && !(pet || serial);

/** What Inspect opens; null for an item with nothing more than its picture. */
export function inspectKind(
	item: PreviewItem,
	/** The kept weapon of the copy, once it is read. */
	weapon?: { defindex: number | null } | null
): InspectKind | null {
	if (item.tf2) {
		return item.tf2.figure ? "model" : null;
	}
	if (item.head) {
		return "head";
	}
	if (item.function?.trim().startsWith(MEDAL_FUNCTION)) {
		return "medal";
	}
	if (petModelOf(item.pet) || isPetKind(item)) {
		return "model";
	}
	const kind = itemPreviewKind(item);
	// A kept weapon that is no TF2 item has no model either.
	if (kind === "weapon" && weapon && weapon.defindex === null) {
		return null;
	}
	if (MODEL_KINDS.has(kind)) {
		return "model";
	}
	return MOVING_KINDS.has(kind) ? "moving" : null;
}
