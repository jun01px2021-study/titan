// Domain contract: items, weapons kept from MvM robots, giants and Legends
// (#894, #1348; owned by the items domain, ARCHITECTURE.md §15.2).
//
// A player who picks up a weapon a robot, giant robot or Legend dropped
// (titan-robotweapons, titan-legends: TF2's dropped weapon, taken with the
// pickup key) keeps it. The plugin sends `items.weapon.keep` with the weapon
// exactly as it dropped: its TF2 item definition, the class and weapon slot it
// belongs to, its entity class and every item attribute with its value. The
// server adds a real inventory copy:
// - the catalog definition is one StoreItem per kept weapon name ("Giant
//   Heavy's Minigun") and rarity, type `KEPT_WEAPON_ITEM_TYPE`, found by
//   `weaponKey`;
// - the weapon itself is per-copy data on the inventory row (`weapon`, shaped
//   as `KeptWeapon` below), carried with the copy like the serial, so two
//   copies of one name keep their own exact stats.
// The loadout (#1349) offers these copies per class and weapon slot; the game
// server builds the weapon from `weapon` (defindex, entityClass, attrs).
//
// A robot's or giant's weapon wears down in use (#1599). The plugin counts it
// and saves it with `items.weapon.wear`, one report per copy at wave end, drop,
// death, class change and leaving. Reports may come late, twice or in any
// order: a copy's durability only goes down, so the lowest one stands. Only a
// report with `broken` and durability 0 breaks the copy: it stays in the
// inventory as Broken for good, and nothing can be done with it.
//
// After changing this file run `bun run game:gen-sp` and `bun run game:gen-docs`.
import { z } from "zod";

import { ObjectIdString } from "../common";
import { defineEvent } from "../registry";
import { ITEM_RARITY_ORDER } from "./items";

/** Where a kept weapon came from. */
export const KEPT_WEAPON_SOURCES = ["robot", "giant", "legend"] as const;
export type KeptWeaponSource = (typeof KEPT_WEAPON_SOURCES)[number];

/**
 * What a weapon brings along besides its own stats, rolled once when it drops
 * (#1656, #1657): base nothing, mythic the robot's attributes, exotic also the
 * robot's health, size and model.
 */
export const KEPT_WEAPON_TIERS = ["base", "mythic", "exotic"] as const;
export type KeptWeaponTier = (typeof KEPT_WEAPON_TIERS)[number];

/** StoreItem `type` of every kept weapon definition. */
export const KEPT_WEAPON_ITEM_TYPE = "Custom Weapon";

/** Most item attributes one kept weapon carries. */
export const KEPT_WEAPON_ATTRS_MAX = 32;

/** Longest weapon name ("Giant Deflector Heavy's Minigun", a Legend's title). */
export const KEPT_WEAPON_TITLE_MAX = 96;

/** A weapon entity a player holds: `tf_weapon_*` (translated for the class) or the all-class `saxxy`. */
export const KEPT_WEAPON_CLASSNAME_RE = /^(tf_weapon_[a-z0-9_]{1,48}|saxxy)$/;

/** One item attribute: its TF2 attribute definition index and value. */
export const KeptWeaponAttr = z.object({
	id: z.number().int().min(1).max(65_535),
	value: z.number().min(-1_000_000).max(1_000_000),
});
export type KeptWeaponAttr = z.infer<typeof KeptWeaponAttr>;

/**
 * The robot, giant or Legend that dropped the weapon, as it was when it died
 * (#1656). Sent for every tier; the tier decides what the holder gets from it.
 */
export const KeptWeaponRobot = z.object({
	/** Its own player attributes (the mission's and its template's), not the weapon's. */
	attrs: z.array(KeptWeaponAttr).max(KEPT_WEAPON_ATTRS_MAX),
	/** Its full health. */
	health: z.number().int().min(1).max(10_000_000),
	/** Its player model ("models/bots/heavy_boss/bot_heavy_boss.mdl"). */
	model: z.string().min(1).max(160),
	/** Its size: 1 is a normal player, most giants are 1.75. */
	scale: z.number().min(0.1).max(10),
});
export type KeptWeaponRobot = z.infer<typeof KeptWeaponRobot>;

/**
 * Where a weapon dropped (#1652), noted at the moment it drops: "Taken from a
 * Giant Soldier on Coal Town, mission Crash Course, wave 4". Raw file names;
 * the website shows the readable ones. The site adds the server itself.
 */
export const KeptWeaponFrom = z.object({
	/** Name of the robot or Legend that carried it ("Giant Soldier"). */
	carrier: z.string().min(1).max(KEPT_WEAPON_TITLE_MAX).optional(),
	/** Map file name ("mvm_coaltown"). */
	map: z.string().min(1).max(128),
	/** Mission file name without folder and `.pop` ("mvm_coaltown_advanced"). */
	mission: z.string().min(1).max(128).optional(),
	/** Wave it dropped in, from 1. */
	wave: z.number().int().min(1).max(999).optional(),
});
export type KeptWeaponFrom = z.infer<typeof KeptWeaponFrom>;

/**
 * A kept weapon, exactly as it dropped. Also the per-copy `weapon` of its
 * inventory row (packages/db items model).
 */
export const KeptWeapon = z.object({
	/** Every item attribute of the dropped weapon, with its exact value (stock schema attributes come with `defindex`). */
	attrs: z.array(KeptWeaponAttr).max(KEPT_WEAPON_ATTRS_MAX),
	/** TF2 class (TFClassType): 1 Scout, 2 Sniper, 3 Soldier, 4 Demoman, 5 Medic, 6 Heavy, 7 Pyro, 8 Spy, 9 Engineer. */
	classType: z.number().int().min(1).max(9),
	/** TF2 item definition index. */
	defindex: z.number().int().min(0).max(65_535),
	/** Durability left when it was kept (#1599); absent (older plugins): full. Ignored for a Legend's weapon, which never wears. */
	durability: z.number().int().min(0).optional(),
	/** Weapon entity class for `classType` ("tf_weapon_minigun"). */
	entityClass: z.string().regex(KEPT_WEAPON_CLASSNAME_RE),
	/** Where it dropped; absent: kept before #1652. */
	from: KeptWeaponFrom.optional(),
	/** Durability of the weapon when fresh (#1599); absent: its source's (@hype/contracts/weapon-wear). */
	maxDurability: z.number().int().min(0).optional(),
	/** Rarity decided when it dropped (#1656); absent (older plugins): worked out from its tier and stats. */
	rarity: z.enum(ITEM_RARITY_ORDER).optional(),
	/** The robot that dropped it; absent: kept before #1656. */
	robot: KeptWeaponRobot.optional(),
	/** Size it is drawn at, 1 to 3: a giant's weapon is bigger (#1599); absent: 1. */
	scale: z.number().min(1).max(3).optional(),
	/** Weapon slot it replaces: 0 primary, 1 secondary, 2 melee. */
	slot: z.number().int().min(0).max(2),
	source: z.enum(KEPT_WEAPON_SOURCES),
	/** Rolled once when it dropped (#1656); absent: base. */
	tier: z.enum(KEPT_WEAPON_TIERS).optional(),
	/** Plain-text name, no colour codes ("Giant Heavy's Minigun", "Legend II · The Larper's Rocket Launcher"). */
	title: z.string().min(1).max(KEPT_WEAPON_TITLE_MAX),
});
export type KeptWeapon = z.infer<typeof KeptWeapon>;

export const itemsWeaponKeep = defineEvent({
	class: "value",
	description:
		"A player picked up a weapon an MvM robot, giant robot or Legend dropped (titan-robotweapons, titan-legends): add it to their Titan inventory as a real copy. The definition is the StoreItem of `weaponKey` `<source>:<defindex>:<title>:<rarity>` (type `Custom Weapon`, created on first keep); the copy carries the weapon as dropped (`KeptWeapon`) as its per-copy `weapon`, and the found-items inbox shows it once. Returns the new inventory row and the name and rarity for the chat line.",
	domain: "items",
	emitters: ["titan-robotweapons", "titan-legends"],
	limits: { perPlayerPerMinute: 6 },
	payload: KeptWeapon.strict(),
	result: z.object({
		inventoryId: z.string(),
		name: z.string(),
		/** Rarity (`ITEM_RARITY_ORDER`). */
		quality: z.string(),
	}),
	type: "items.weapon.keep",
});

export const itemsWeaponWear = defineEvent({
	class: "value",
	description:
		"The wear of a kept robot or giant weapon (#1599), one report per copy at wave end, drop, death, class change and leaving. The copy's durability only goes down: a repeated, late or higher report changes nothing and answers with the current number. `broken` is valid only with durability 0 and marks the copy as Broken, once: it stays in the inventory for good, out of the loadout, and nothing can be done with it; durability 0 without it is stored as 1. A copy the player no longer has is answered with durability 0, nothing changed.",
	domain: "items",
	emitters: ["titan-robotweapons"],
	limits: { perPlayerPerMinute: 60 },
	payload: z
		.object({
			/** The weapon broke in the player's hands: the copy is Broken for good. */
			broken: z.boolean(),
			/** Durability left. */
			durability: z.number().int().min(0),
			inventoryId: ObjectIdString,
		})
		.strict()
		.refine((p) => !p.broken || p.durability === 0, {
			message: "`broken` needs durability 0",
		}),
	result: z.object({
		/** True for the report that broke the copy. */
		broken: z.boolean(),
		/** Durability of the copy after this report; 0 once it is gone. */
		durability: z.number().int().min(0),
	}),
	type: "items.weapon.wear",
});
