// AFK sprites as inventory items (#1435): the picture over a player's head
// while they are AFK. Everyone has the default moon for free, with an empty
// slot, so the moon is not an item. An AFK Sprite is a normal item of type
// "AFK Sprite" named "AFK Sprite: <design>"; its `function` is one of
// AFK_SPRITES. titan-effects/afk_sprite.sp draws
// materials/Titan2/Content/Misc/AFK_<file>.vmt (its s_AfkFiles names the file
// of each design), and the moon on a server that does not have it.
//
// Pure data and functions: web, native and the server import this file.

/** The stored item type of an AFK sprite. */
export const AFK_SPRITE_ITEM_TYPE = "AFK Sprite";

/** Item names of AFK sprites start with this. */
export const AFK_SPRITE_NAME_PREFIX = "AFK Sprite: ";

/** The AFK sprite's loadout slot. */
export const AFK_SPRITE_SLOT_ID = 85;

/** The slot's key in the game's loadout (game-contract LOADOUT_SLOTS). */
export const AFK_SPRITE_SLOT_KEY = "afksprite";

/** The slot's name, on the site and in game. */
export const AFK_SPRITE_SLOT_LABEL = "AFK Sprite";

/** Every design: the item's `function` and its name. */
export const AFK_SPRITES = {
	BreadTeleporter: "Left in the Teleporter",
	CamperVan: "Blinds Down",
	ClampedCart: "Clamped Cart",
	Classic_Outline: "Classic",
	Coffee: "Coffee Break",
	Cutout: "Cardboard Decoy",
	Doctor: "The Doctor Is Out",
	DoveNest: "Nobody Home",
	Fishing: "Gone Fishing",
	Hourglass: "Australium Hourglass",
	Hungover: "Hungover",
	Pyroland: "Pyroland Dreams",
	RespawnTimer: "Respawn in 99:99",
	Sandvich: "Sandvich Break",
	Sentry: "Sentry on Standby",
	SleepingEye: "Monoculus Shuteye",
	Snore: "Heavy Snoring",
	SnowGlobe: "Snowed In",
	Toolbox: "Toolbox Nap",
	Unplugged: "Unplugged",
} as const;

export type AfkSprite = keyof typeof AFK_SPRITES;

/** The designs' functions, in order. */
export const AFK_SPRITE_KEYS = Object.keys(AFK_SPRITES) as [
	AfkSprite,
	...AfkSprite[],
];

/** Whether a function is one of the designs. */
export const isAfkSprite = (
	value: string | null | undefined
): value is AfkSprite => Object.hasOwn(AFK_SPRITES, value ?? "");

/** The picture of a design, the same art as the sprite in game. */
export const afkSpriteImage = (sprite: AfkSprite): string =>
	`art/items/afk-${sprite.toLowerCase().replaceAll("_", "-")}.webp`;

/** The functions the Item Editor accepts for an AFK sprite. */
export const AFK_SPRITE_FUNCTION_FORMAT = new RegExp(
	`^(?:${AFK_SPRITE_KEYS.join("|")})$`
);

/** Whether an item type is the AFK sprite type (a "Limited" one too). */
export const isAfkSpriteItemType = (type: string | null | undefined): boolean =>
	(type ?? "").includes(AFK_SPRITE_ITEM_TYPE);
