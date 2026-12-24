// The item picture of a Workshop item (#1364). The Workshop thumbnail is the
// submission's card on the Workshop and nothing else: it is never the item's
// picture. When a submission is accepted, its store item gets the picture
// items of its kind already use:
// - "drawn": the shared picture of its type, which the site draws from the
//   item's own name and colour (apps/web/src/components/items/generated-art:
//   a name tag with its words, dye cans, a horn, a record), like every other
//   name tag, dye, call, cry and song in the shop. A Paint Can is drawn in
//   its paint, a Death Ragdoll has the picture of its look, and a nameplate,
//   avatar frame or name style of the Item Designer is the look itself;
// - "text": no picture; text items (./item-effects) are drawn from their own
//   text and colour, like the shop's Chat Bubbles;
// - "own": every other kind (emotes, sprays, weapons, ...) has art of its
//   own, which the creator gives as the submission's item picture.
// An "own" kind with no item picture cannot be generated: the accept is
// refused with `problem` and staff are told, never the thumbnail instead.
import {
	deathRagdollImage,
	isDeathRagdollItemType,
	isDeathRagdollLook,
} from "./death-ragdolls";
import { itemEffectOf } from "./item-effects";
import { siteFlairImage, siteItemOfFunction } from "./site-items";
import { designerKindForItemType } from "./workshop-designer";

/** The shared picture of each drawn type (the old site's generic pictures). */
export const DRAWN_ITEM_IMAGES: Readonly<Record<string, string>> = {
	"Battle Call": "images/items/battle_cry.png",
	"Building Title": "images/items/name_tag.png",
	"Charge Reaction": "images/items/battle_cry.png",
	"Chat Dye": "images/items/chat_paint.png",
	"Death Cry": "images/items/death_sound.png",
	"Dispenser Theme": "images/items/dispenser_music_2.png",
	"Limited Name Tag": "images/items/name_tag.png",
	"Medic Cry": "images/items/medic_call.png",
	"Name Dye": "images/items/name_paint.png",
	"Name Tag": "images/items/name_tag.png",
	"Paint Can": "images/items/name_paint.png",
	"Player Title": "images/items/name_tag.png",
	REM: "images/items/rem.png",
	"Signature Name Tag": "images/items/name_tag.png",
	"Spawn Music": "images/items/rem.png",
	"Taunt Reaction": "images/items/battle_cry.png",
	"Ubercharge Reaction": "images/items/battle_cry.png",
	"Upgrade Station Music": "images/items/rem.png",
};

export type WorkshopItemImage =
	| { how: "drawn" | "own" | "text"; image: string; problem: null }
	| { how: null; image: null; problem: string };

/**
 * The store item picture of an accepted Workshop item of `type` (pure).
 * `itemImage` is the submission's own item picture; the thumbnail is not an
 * input on purpose. `fn` is the item's function: a Death Ragdoll's look says
 * which picture it gets (the mixed one while the look is not known), and a
 * designed look of the website is drawn from its function alone.
 */
export function workshopItemImage(
	type: string | null | undefined,
	itemImage: string | null | undefined,
	fn?: string | null
): WorkshopItemImage {
	const kind = (type ?? "").trim();
	if (isDeathRagdollItemType(kind)) {
		const look = isDeathRagdollLook(fn) ? fn : "Random";
		return { how: "drawn", image: deathRagdollImage(look), problem: null };
	}
	const look = siteItemOfFunction(fn);
	if (look && designerKindForItemType(kind, fn)?.piece) {
		return { how: "drawn", image: siteFlairImage(look.id), problem: null };
	}
	const drawn = DRAWN_ITEM_IMAGES[kind];
	if (drawn) {
		return { how: "drawn", image: drawn, problem: null };
	}
	if (itemEffectOf(kind)) {
		return { how: "text", image: "", problem: null };
	}
	const own = (itemImage ?? "").trim();
	if (own) {
		return { how: "own", image: own, problem: null };
	}
	return {
		how: null,
		image: null,
		problem: `A ${kind || "item"} needs its own item picture, and the submission has none (the Workshop thumbnail is not used as the item picture).`,
	};
}

/** The "?" placeholder of the old site: no picture. */
const PLACEHOLDER = /^\/*(?:assets\/)?images\/items\/unknown\.(?:png|gif)$/i;

/**
 * The picture an accepted item has to show, given the one it has or staff set
 * (`current`). That one stays, unless it came from the submission
 * (`isSubmissionPicture`) or is none: then it is the generated one, or a
 * `problem` staff are told about.
 */
export function acceptedItemImage(
	type: string | null | undefined,
	current: string | null | undefined,
	submission: { itemImage?: string | null; thumbnail?: string | null },
	fn?: string | null
): WorkshopItemImage {
	const shown = (current ?? "").trim();
	const isMissing = shown === "" || PLACEHOLDER.test(shown);
	if (isMissing || isSubmissionPicture(type, shown, submission, fn)) {
		return workshopItemImage(type, submission.itemImage, fn);
	}
	return { how: "own", image: current ?? "", problem: null };
}

/**
 * Whether a store item's picture came from its submission and has to go: the
 * Workshop thumbnail on any kind, and the submission's own item picture on a
 * kind that is drawn or text. A picture staff set by hand is neither.
 */
export function isSubmissionPicture(
	type: string | null | undefined,
	current: string | null | undefined,
	submission: { itemImage?: string | null; thumbnail?: string | null },
	fn?: string | null
): boolean {
	const shown = (current ?? "").trim();
	if (!shown) {
		return false;
	}
	if (shown === (submission.thumbnail ?? "").trim()) {
		return true;
	}
	const { how } = workshopItemImage(type, submission.itemImage, fn);
	return (
		(how === "drawn" || how === "text") &&
		shown === (submission.itemImage ?? "").trim()
	);
}
