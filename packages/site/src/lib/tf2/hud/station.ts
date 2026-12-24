// What TF2's upgrade station shows on the board (Mann vs. Machine): each
// class's stock weapons with their backpack icons, one tab each, and the
// upgrades the first weapon can take. Steps, prices and level counts are
// TF2's own (scripts/items/mvm_upgrades.txt); how many are bought is a sample.

import type { TfClass } from "@hype/tf-stage";

/** The credits the sample player has left. */
export const STATION_CREDITS = 150;

export interface StationWeapon {
	/** The backpack icon under /assets/tf/icons. */
	icon: string;
	name: string;
}

export interface StationUpgrade {
	/** Levels bought on this visit: a dot in a dark ring, and can be sold. */
	bought: number;
	/** The attribute text once bought, after the total. */
	effect: string;
	/** A picture in mvm/; -off is the grey one TF2 shows when you cannot pay. */
	icon: string;
	label: string;
	max: number;
	/** Levels kept from an earlier wave: a full dot. */
	owned: number;
	price: number;
	step: number;
	unit: "" | "%";
}

const gun = (name: string, file: string): StationWeapon => ({
	icon: `backpack/weapons/${file}`,
	name,
});

const SHOTGUN = gun("Shotgun", "w_models/w_shotgun");
const PISTOL = gun("Pistol", "c_models/c_pistol");

/** The weapon tabs in TF2's order; the first one is open. */
export const STATION_WEAPONS: Readonly<
	Record<TfClass, readonly [StationWeapon, ...StationWeapon[]]>
> = {
	demoman: [
		gun("Grenade Launcher", "w_models/w_grenadelauncher"),
		gun("Stickybomb Launcher", "w_models/w_stickybomb_launcher"),
		gun("Bottle", "w_models/w_bottle"),
	],
	engineer: [SHOTGUN, PISTOL, gun("Wrench", "w_models/w_wrench")],
	heavy: [
		gun("Minigun", "w_models/w_minigun"),
		SHOTGUN,
		gun("Fists", "v_models/v_fist_heavy"),
	],
	medic: [
		gun("Syringe Gun", "w_models/w_syringegun"),
		gun("Medi Gun", "c_models/c_medigun/c_medigun"),
		gun("Bonesaw", "c_models/c_bonesaw/c_bonesaw"),
	],
	pyro: [
		gun("Flame Thrower", "c_models/c_flamethrower/c_flamethrower"),
		SHOTGUN,
		gun("Fire Axe", "c_models/c_fireaxe_pyro/c_fireaxe_pyro"),
	],
	scout: [
		gun("Scattergun", "c_models/c_scattergun"),
		PISTOL,
		gun("Bat", "c_models/c_bat"),
	],
	sniper: [
		gun("Sniper Rifle", "w_models/w_sniperrifle"),
		gun("SMG", "w_models/w_smg"),
		gun("Kukri", "w_models/w_machete"),
	],
	soldier: [
		gun("Rocket Launcher", "w_models/w_rocketlauncher"),
		SHOTGUN,
		gun("Shovel", "w_models/w_shovel"),
	],
	spy: [
		gun("Revolver", "w_models/w_revolver"),
		gun("Knife", "w_models/w_knife"),
		gun("Sapper", "w_models/w_sapper"),
	],
};

const DAMAGE: StationUpgrade = {
	bought: 4,
	effect: "damage bonus",
	icon: "damage-off",
	label: "Damage",
	max: 4,
	owned: 0,
	price: 400,
	step: 25,
	unit: "%",
};
/** The grenade launcher pays more for smaller steps. */
const GRENADE_DAMAGE: StationUpgrade = { ...DAMAGE, price: 500, step: 20 };
const CLIP: StationUpgrade = {
	bought: 1,
	effect: "clip size",
	icon: "clip-off",
	label: "Clip Size",
	max: 4,
	owned: 0,
	price: 400,
	step: 50,
	unit: "%",
};
/** Rocket and grenade launchers gain whole shots. */
const ROUNDS: StationUpgrade = {
	...CLIP,
	label: "clip size",
	step: 2,
	unit: "",
};
const AMMO: StationUpgrade = {
	bought: 0,
	effect: "max primary ammo",
	icon: "ammo-off",
	label: "Ammo Capacity",
	max: 3,
	owned: 0,
	price: 250,
	step: 50,
	unit: "%",
};
const RELOAD: StationUpgrade = {
	bought: 0,
	effect: "faster reload time",
	icon: "reload-off",
	label: "Reload Speed",
	max: 3,
	owned: 3,
	price: 250,
	step: 20,
	unit: "%",
};
const FIRING: StationUpgrade = {
	bought: 0,
	effect: "faster firing speed",
	icon: "firing-off",
	label: "Firing Speed",
	max: 4,
	owned: 0,
	price: 200,
	step: 10,
	unit: "%",
};
const MINIGUN_FIRING: StationUpgrade = { ...FIRING, bought: 2, price: 350 };
const HEAL: StationUpgrade = {
	bought: 0,
	effect: "health restored on kill",
	icon: "heal-off",
	label: "Health On Kill",
	max: 4,
	owned: 0,
	price: 200,
	step: 25,
	unit: "",
};
const FLIGHT: StationUpgrade = {
	bought: 0,
	effect: "projectile speed",
	icon: "speed",
	label: "Projectile Speed",
	max: 4,
	owned: 0,
	price: 150,
	step: 25,
	unit: "%",
};

const BULLETS = [DAMAGE, CLIP, AMMO, RELOAD, FIRING, HEAL] as const;

/** The first weapon's upgrades, in the order TF2 lists them. */
export const STATION_UPGRADES: Readonly<
	Record<TfClass, readonly StationUpgrade[]>
> = {
	demoman: [GRENADE_DAMAGE, ROUNDS, AMMO, RELOAD, FIRING, HEAL, FLIGHT],
	engineer: BULLETS,
	heavy: [AMMO, MINIGUN_FIRING, HEAL],
	medic: [CLIP, AMMO, RELOAD, FIRING, HEAL],
	pyro: [DAMAGE, AMMO, HEAL],
	scout: BULLETS,
	sniper: [DAMAGE, AMMO, RELOAD, HEAL],
	soldier: [DAMAGE, ROUNDS, AMMO, RELOAD, FIRING, HEAL, FLIGHT],
	spy: BULLETS,
};

/** What the next level adds, as its tile says: "+25% Damage". */
export function upgradeOffer({ label, step, unit }: StationUpgrade): string {
	return `+${step}${unit} ${label}`;
}

/** What the levels so far add up to, under the weapon's name. */
export function boughtStats(upgrades: readonly StationUpgrade[]): string[] {
	return upgrades
		.filter(({ bought, owned }) => bought + owned > 0)
		.map(
			({ bought, effect, owned, step, unit }) =>
				`+${(bought + owned) * step}${unit} ${effect}`
		);
}
