// Unusual titles (#1449) and gravestones (#1722): a title, building title or
// Gravestone Message from a chest has a small chance to come out with a TF2
// Unusual effect. The effect belongs to that one
// copy (`InventoryItem.unusual`, an effect id) and stays with it when it
// changes hands.
//
// The chest's odds and the server's roll read the chance from here. Free of
// zod and of the effect list (./unusual-effect-list.ts, server only): web and
// native import this file.
import { BUILDING_TITLE_ITEM_TYPE } from "./building-titles";
import { TITLE_ITEM_TYPE } from "./player-titles";

/**
 * Every item type that can come out of a chest Unusual, and what the chest's
 * odds call it. The roll, the odds and the snapshot all follow this list: a new
 * type is one line here, and then its effect in game. Also as "Limited ..." and
 * "Signature ...".
 */
export const UNUSUAL_ITEM_TYPES: readonly { type: string; words: string }[] = [
	{ type: TITLE_ITEM_TYPE, words: "title" },
	{ type: BUILDING_TITLE_ITEM_TYPE, words: "building title" },
	{ type: "Gravestone Message", words: "gravestone" },
];

/** UNUSUAL_ITEM_TYPES as a pattern on an item's type, for a database query too. */
export const UNUSUAL_TYPE_PATTERN = `^\\s*((Limited|Signature) )?(${UNUSUAL_ITEM_TYPES.map(({ type }) => type).join("|")})\\s*$`;

const UNUSUAL_TYPE = new RegExp(UNUSUAL_TYPE_PATTERN);

/** "title, building title or gravestone". */
export const unusualTypeWords = (): string => {
	const words = UNUSUAL_ITEM_TYPES.map((entry) => entry.words);
	return `${words.slice(0, -1).join(", ")} or ${words.at(-1)}`;
};

/** Chance in percent that one of UNUSUAL_ITEM_TYPES from a chest is Unusual. */
export const UNUSUAL_TITLE_CHANCE_PCT = 5;

/** An Unusual effect as shown: TF2's effect id and English name. */
export interface UnusualEffectView {
	id: number;
	name: string;
}

/** Whether a chest can give an item of this type as Unusual. */
export const canBeUnusual = (type: string | null | undefined): boolean =>
	UNUSUAL_TYPE.test(type ?? "");

/** "Unusual Effect: Burning Flames", as TF2 words it. */
export const unusualLine = (unusual: Pick<UnusualEffectView, "name">): string =>
	`Unusual Effect: ${unusual.name}`;

/** `name` with "Unusual" in front when the copy has an effect. */
export const unusualName = (
	unusual: UnusualEffectView | null | undefined,
	name: string
): string => (unusual ? `Unusual ${name}` : name);
