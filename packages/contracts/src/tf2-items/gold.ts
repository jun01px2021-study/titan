// The weapons TF2 has in gold. An Australium is a weapon in its gold style with
// the attribute that calls it Australium. The item data does not say which
// weapons have that style, so they are listed here, each with its gold backpack
// picture. Three more only come in gold: nothing has to be switched on.

import { sameWeapon } from "./look";

/** Every weapon with an Australium version, by the item number that has the
 * gold style. Stock weapons have none under their own number, only under that
 * of their upgradeable twin (sameWeapon). The picture is one of the game's
 * materials/backpack/ files. */
const GOLD_PICTURES: Readonly<Record<number, string>> = {
	36: "weapons/c_models/c_leechgun/c_leechgun_gold",
	38: "weapons/c_models/c_axtinguisher/c_axtinguisher_pyro_gold",
	45: "weapons/c_models/c_double_barrel_gold",
	61: "weapons/c_models/c_ambassador/c_ambassador_gold",
	132: "weapons/c_models/c_claymore/c_claymore_gold",
	141: "weapons/c_models/c_frontierjustice/c_frontierjustice_gold",
	194: "weapons/w_models/w_knife_gold",
	197: "weapons/w_models/w_wrench_gold",
	200: "weapons/w_models/w_scattergun_gold",
	201: "weapons/w_models/w_sniperrifle_gold",
	202: "weapons/w_models/w_minigun_gold",
	203: "weapons/c_models/c_smg/c_smg_gold",
	205: "weapons/w_models/w_rocketlauncher_gold",
	206: "weapons/w_models/w_grenadelauncher_gold",
	207: "weapons/w_models/w_stickybomb_launcher_gold",
	208: "weapons/c_models/c_flamethrower/c_flamethrower_gold",
	211: "weapons/w_models/w_medigun_gold",
	228: "workshop/weapons/c_models/c_blackbox/c_blackbox_gold",
	424: "workshop/weapons/c_models/c_tomislav/c_tomislav_gold",
};

/** Weapons that are gold by themselves: Golden Wrench, Saxxy, Golden Frying Pan. */
export const ALWAYS_GOLD: readonly number[] = [169, 423, 1071];

/** The Golden Frying Pan: gold in its first style, plain without a style. */
export const GOLDEN_PAN = 1071;

export interface GoldWeapon {
	/** The item number TF2 shows in gold. */
	defindex: number;
	/** The gold backpack picture, named as the item data names pictures. */
	picture: string;
}

export const GOLD_WEAPONS: readonly GoldWeapon[] = Object.entries(
	GOLD_PICTURES
).map(([defindex, picture]) => ({
	defindex: Number(defindex),
	picture: `backpack/${picture}`,
}));

/** The Australium version of a weapon; undefined when TF2 made none. */
export function goldWeapon(defindex: number): GoldWeapon | undefined {
	const same = sameWeapon(defindex);
	return GOLD_WEAPONS.find((gold) => same.includes(gold.defindex));
}

/** The number a loadout's weapon has in the game, and its counts with it
 * (#1911): an Australium has that of its gold twin, and a Festive one that of
 * the copy players can upgrade, as TF2 lights no weapon of a class's own kit. */
export const gameDefindex = ({
	australium,
	defindex,
	festive,
}: {
	australium?: boolean;
	defindex: number;
	festive?: boolean;
}): number =>
	(australium ? goldWeapon(defindex)?.defindex : undefined) ??
	(festive ? Math.max(...sameWeapon(defindex)) : defindex);
