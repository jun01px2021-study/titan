// Unusual titles (#1449), gravestones (#1722), emotes, AFK sprites, custom
// taunts (#1727), pet titles (#1949) and mini hats (#1998): one of them from a chest has a small
// chance to come out with a TF2 Unusual effect. The effect belongs to that copy
// (`InventoryItem.unusual`, an effect id) and stays with it when it changes hands.
//
// The chest's odds and the server's roll read the chance from here. Free of
// zod and of the effect list (./unusual-effect-list.ts, server only): web and
// native import this file.
import { AFK_SPRITE_ITEM_TYPE } from "./afk-sprites";
import { BUILDING_TITLE_ITEM_TYPE } from "./building-titles";
import { MINI_HAT_ITEM_TYPE } from "./mini-hat-type";
import { PET_TITLE_ITEM_TYPE } from "./pets/title-item";
import { TITLE_ITEM_TYPE } from "./player-titles";
import { TAUNT_ITEM_TYPE } from "./taunt-type";

/**
 * The effects a type is drawn with: "hat" and "taunt" as TF2 sorts them, "any"
 * for every kind (./unusual-effect-list.ts unusualRollEffects).
 */
export type UnusualDraw = "any" | "hat" | "taunt";

export interface UnusualItemType {
	draws: UnusualDraw;
	/** The stored item type. */
	type: string;
	/** What the chest's odds call it. */
	words: string;
}

/**
 * Every item type that can come out of a chest Unusual. A picture over the head
 * or a mini hat takes a hat's effects and a custom taunt a taunt's: TF2 made them for that
 * place, and the game shows no other kind on a taunt. The roll, the odds and the
 * snapshot all follow this list: a new type is one line here, and then its
 * effect in game. Also as "Limited ..." and "Signature ...".
 */
export const UNUSUAL_ITEM_TYPES: readonly UnusualItemType[] = [
	{ draws: "any", type: TITLE_ITEM_TYPE, words: "title" },
	{ draws: "any", type: BUILDING_TITLE_ITEM_TYPE, words: "building title" },
	{ draws: "any", type: PET_TITLE_ITEM_TYPE, words: "pet title" },
	{ draws: "any", type: "Gravestone Message", words: "gravestone" },
	{ draws: "hat", type: "Emote", words: "emote" },
	{ draws: "hat", type: AFK_SPRITE_ITEM_TYPE, words: "AFK sprite" },
	{ draws: "hat", type: MINI_HAT_ITEM_TYPE, words: "mini hat" },
	{ draws: "taunt", type: TAUNT_ITEM_TYPE, words: "custom taunt" },
];

/** UNUSUAL_ITEM_TYPES as a pattern on an item's type, for a database query too. */
export const UNUSUAL_TYPE_PATTERN = `^\\s*((Limited|Signature) )?(${UNUSUAL_ITEM_TYPES.map(({ type }) => type).join("|")})\\s*$`;

const UNUSUAL_TYPE = new RegExp(UNUSUAL_TYPE_PATTERN);

/** "title, building title, ... or custom taunt". */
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

/** The effects a type is drawn with, or null for one that can't be Unusual. */
export function unusualDraw(
	type: string | null | undefined
): UnusualDraw | null {
	const plain = UNUSUAL_TYPE.exec(type ?? "")?.[3];
	return (
		UNUSUAL_ITEM_TYPES.find((entry) => entry.type === plain)?.draws ?? null
	);
}

/** "Unusual Effect: Burning Flames", as TF2 words it. */
export const unusualLine = (unusual: Pick<UnusualEffectView, "name">): string =>
	`Unusual Effect: ${unusual.name}`;

/** `name` with "Unusual" in front when the copy has an effect. */
export const unusualName = (
	unusual: UnusualEffectView | null | undefined,
	name: string
): string => (unusual ? `Unusual ${name}` : name);
