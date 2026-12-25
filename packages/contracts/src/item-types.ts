// Every item type of the shop (./shop-categories, and the tools and Paint Cans
// of ./consumable-kinds) and who makes it (#1630): the one list behind the Item
// Designer's type picker. The record needs an entry for every one, so a new
// type does not compile until someone says whether players can make it, in which
// group of the picker it sits and with which designer
// (./workshop-designer-kinds), or why only staff make it.
// `./item-types.test.ts` checks the other direction: every designer is here.
//
// Pure data: web and the server import this file.
import {
	CONSUMABLE_KIND_TYPES,
	type ConsumableKindType,
} from "./consumable-kinds";
import { SHOP_ITEM_CATEGORIES, type ShopCategory } from "./shop-categories";
import {
	DESIGNER_KINDS,
	type DesignerKind,
	type DesignerKindId,
} from "./workshop-designer-kinds";

/** A stored type of what the shop sells. */
export type ShopItemType = Exclude<ShopCategory, "Any"> | ConsumableKindType;

/** Every one of them: the shop's categories, then what Consumable lists. */
export const SHOP_ITEM_TYPES: readonly ShopItemType[] = [
	...(SHOP_ITEM_CATEGORIES as readonly Exclude<ShopCategory, "Any">[]),
	...CONSUMABLE_KIND_TYPES,
];

/** The groups of the Item Designer's type picker, in its order. */
export const ITEM_TYPE_GROUPS = [
	{ id: "chat", label: "Chat" },
	{ id: "titles", label: "Titles" },
	{ id: "sounds", label: "Sounds" },
	{ id: "looks", label: "Looks" },
	{ id: "effects", label: "Effects" },
] as const;
export type ItemTypeGroupId = (typeof ITEM_TYPE_GROUPS)[number]["id"];

/**
 * A type players make. `designers` is empty until its designer is built, and
 * holds several when the type has several looks.
 */
interface PlayerMadeType {
	designers: readonly DesignerKindId[];
	group: ItemTypeGroupId;
}

/** A type players cannot make on the site, and why. */
interface StaffMadeType {
	staffOnly: string;
}

export type ItemTypeEntry = PlayerMadeType | StaffMadeType;

const made = (
	group: ItemTypeGroupId,
	...designers: readonly DesignerKindId[]
): PlayerMadeType => ({ designers, group });
const staff = (staffOnly: string): StaffMadeType => ({ staffOnly });

export const ITEM_TYPES: Readonly<Record<ShopItemType, ItemTypeEntry>> = {
	"AFK Sprite": staff("Its art is a game file that every server loads."),
	Backbling: staff("A model of TF2 itself, so it needs no new file."),
	Badge: made("looks", "badge"),
	"Battle Call": made("sounds", "battle-call"),
	"Battle Pass": staff("A battle pass is a season with its own rewards."),
	"Building Title": made("titles", "building-title"),
	"Charge Reaction": made("sounds", "charge-reaction"),
	"Chat Bubble": made("chat", "chat-bubble"),
	"Chat Dye": made("chat", "chat-dye"),
	Chest: staff("A chest is a list of drops with odds."),
	Consumable: staff("What it does when used is built into the game."),
	"Dead Tag": made("chat", "dead-tag"),
	"Death Card": made("effects", "death-card"),
	"Death Cry": made("sounds", "death-cry"),
	"Death Ragdoll": made("effects", "death-ragdoll"),
	"Description Tag": staff("What it does when used is built into the site."),
	"Dispenser Theme": made("sounds", "dispenser-theme"),
	Emote: made("effects", "emote"),
	"Entrance Theme": staff("A sound of TF2 itself, so it needs no new file."),
	"Event Coin": staff("Handed out for taking part in an event."),
	"Gravestone Message": made("effects", "gravestone-message"),
	"Hud Title": made("titles", "hud-title"),
	"Join Location": staff("The places are written by staff."),
	"Join Message": made("chat", "join-message"),
	"Join Team Message": made("chat", "join-team-message"),
	"Leave Message": made("chat", "leave-message"),
	"Limited Name Tag": staff("A Name Tag staff release in a limited number."),
	"Medic Cry": made("sounds", "medic-cry"),
	"Mention Sound": made("sounds", "mention-sound"),
	Miscellaneous: staff("What it does when used is built into the game."),
	"Name Dye": made("chat", "name-dye"),
	"Name Tag": made("chat", "name-tag"),
	"Naming Tag": staff("What it does when used is built into the site."),
	"Paint Can": made("looks", "paint-can"),
	Passive: staff("What it does while worn is built into the game."),
	"Mini Hat": staff("A model of TF2 itself, so it needs no new file."),
	"Pet Egg": staff("What hatches from it is built into the site."),
	"Pet Food": staff("How it feeds a pet is built into the site."),
	"Pet Title": staff("The words are written by staff."),
	"Player Title": made("titles", "title"),
	"Prefix Divider": made("chat", "prefix-divider"),
	"Profile Theme": made("looks"),
	REM: made("sounds", "rem"),
	"Round Music": staff("Music of TF2 itself, so it needs no new file."),
	"Round Start Music": staff("Music of TF2 itself, so it needs no new file."),
	"Say Sound": staff("A sound of TF2 itself, so it needs no new file."),
	"Signature Name Tag": staff("A Name Tag signed by a member of the team."),
	// Hats, poses and the rest still come with the normal form.
	"Site Look": made("looks", "nameplate", "avatar-frame", "name-style"),
	"Site Theme": staff(
		"Its look is built into the website: send your idea with the normal form."
	),
	"Spawn Music": made("sounds", "spawn-music"),
	"Spectator Tag": made("chat", "spectator-tag"),
	"Spray Sound": staff("A sound of TF2 itself, so it needs no new file."),
	"Strange Count Transfer Tool": staff(
		"What it does when used is built into the site."
	),
	Strangifier: staff("What it does when used is built into the site."),
	Taunt: staff("Its dance is made with Valve's own tools, by staff."),
	"Taunt Reaction": made("sounds", "taunt-reaction"),
	"Title Resizer": staff("What it does when used is built into the site."),
	"Trading Card": staff("Cards come out in sets, numbered by staff."),
	Trail: made("effects", "trail"),
	Trash: staff("Dropped by the game, worth nothing on purpose."),
	"Ubercharge Reaction": made("sounds", "ubercharge-reaction"),
	"Upgrade Station Music": made("sounds", "upgrade-music"),
	"Voice Line Message": staff("The messages are written by staff."),
	Weapon: staff(
		"Needs files made with Valve's tools: sent with the normal form."
	),
	"Weapon Reinforcement Kit": staff(
		"What it does when used is built into the site."
	),
	"Weapon Repair Kit": staff("What it does when used is built into the site."),
};

/** Whether players make items of this type. */
export const isPlayerMadeType = (
	entry: ItemTypeEntry
): entry is PlayerMadeType => "group" in entry;

/** Types players will make whose designer is not built yet. */
export const ITEM_TYPES_WITHOUT_DESIGNER: readonly ShopItemType[] =
	SHOP_ITEM_TYPES.filter((type) => {
		const entry = ITEM_TYPES[type];
		return isPlayerMadeType(entry) && entry.designers.length === 0;
	});

/** The designer kinds of one group, in the designer's own order. */
export const designerKindsInGroup = (group: ItemTypeGroupId): DesignerKind[] =>
	DESIGNER_KINDS.filter((kind) => {
		const entry = Object.hasOwn(ITEM_TYPES, kind.itemType)
			? ITEM_TYPES[kind.itemType as ShopItemType]
			: null;
		return entry !== null && isPlayerMadeType(entry) && entry.group === group;
	});
