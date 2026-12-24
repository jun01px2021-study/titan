// The weapons that can be found or unboxed with random stats (#1838): every TF2
// weapon a player attacks or heals with, once per class that carries it.
// Not here: another look of the same weapon, and what has no attack of its own
// or works through code that ignores stats (watches, shields, banners, food and
// drinks, jars, throwables, sappers, the Wrangler, the Short Circuit).
//
// One line per weapon: definition index | name | class (TFClassType) | slot
// (0 primary, 1 secondary, 2 melee) | entity without "tf_weapon_" | kind
// (./weapon-kinds) | attributes the TF2 weapon already has that the roller knows |
// stat groups that do nothing on it. From TF2's own item list.
// Pure: no database.
import { WEAPON_KINDS, type WeaponKind } from "./weapon-kinds";

const WEAPONS = `
200 | Scattergun | 1 | 0 | scattergun | scattergun | - | -
45 | Force-a-Nature | 1 | 0 | scattergun | scattergun | 1 3 6 45 | -
220 | Shortstop | 1 | 0 | handgun_scout_primary | scattergun | 241 | ammoPrimary
448 | Soda Popper | 1 | 0 | soda_popper | scattergun | 3 6 97 | -
772 | Baby Face's Blaster | 1 | 0 | pep_brawler_blaster | scattergun | 3 54 | -
1103 | Back Scatter | 1 | 0 | scattergun | scattergun | 3 36 | -
199 | Shotgun | 9 | 0 | shotgun_primary | shotgun | - | -
141 | Frontier Justice | 9 | 0 | sentry_revenge | shotgun | 3 | -
527 | Widowmaker | 9 | 0 | shotgun_primary | shotgun | - | ammoPrimary clip reload
1153 | Panic Attack | 9 | 0 | shotgun_primary | shotgun | 1 45 547 | -
997 | Rescue Ranger | 9 | 0 | shotgun_building_rescue | rescue | 3 77 | -
199 | Shotgun | 3 | 1 | shotgun_soldier | shotgun | - | -
415 | Reserve Shooter | 3 | 1 | shotgun_soldier | shotgun | 3 547 | -
1153 | Panic Attack | 3 | 1 | shotgun_soldier | shotgun | 1 45 547 | -
199 | Shotgun | 7 | 1 | shotgun_pyro | shotgun | - | -
415 | Reserve Shooter | 7 | 1 | shotgun_pyro | shotgun | 3 547 | -
1153 | Panic Attack | 7 | 1 | shotgun_pyro | shotgun | 1 45 547 | -
199 | Shotgun | 6 | 1 | shotgun_hwg | shotgun | - | -
425 | Family Business | 6 | 1 | shotgun_hwg | shotgun | 1 4 6 | -
1153 | Panic Attack | 6 | 1 | shotgun_hwg | shotgun | 1 45 547 | -
209 | Pistol | 1 | 1 | pistol_scout | pistol | - | -
449 | Winger | 1 | 1 | handgun_scout_secondary | pistol | 2 3 | -
773 | Pretty Boy's Pocket Pistol | 1 | 1 | handgun_scout_secondary | pistol | 3 6 16 | -
209 | Pistol | 9 | 1 | pistol | pistol | - | -
203 | SMG | 2 | 1 | smg | smg | - | -
751 | Cleaner's Carbine | 2 | 1 | charged_smg | smg | 3 5 | -
210 | Revolver | 8 | 1 | revolver | revolver | - | -
61 | Ambassador | 8 | 1 | revolver | revolver | 1 5 | -
224 | L'Etranger | 8 | 1 | revolver | revolver | 1 | -
460 | Enforcer | 8 | 1 | revolver | revolver | 5 | -
525 | Diamondback | 8 | 1 | revolver | revolver | 1 | -
205 | Rocket Launcher | 3 | 0 | rocketlauncher | rocket | - | -
127 | Direct Hit | 3 | 0 | rocketlauncher_directhit | rocket | 2 100 103 | -
228 | Black Box | 3 | 0 | rocketlauncher | rocket | 3 741 | -
414 | Liberty Launcher | 3 | 0 | rocketlauncher | rocket | 1 4 103 | -
730 | Beggar's Bazooka | 3 | 0 | rocketlauncher | rocket | 100 241 394 411 424 | -
1104 | Air Strike | 3 | 0 | rocketlauncher_airstrike | rocket | 1 100 | -
441 | Cow Mangler 5000 | 3 | 0 | particle_cannon | energy | - | -
442 | Righteous Bison | 3 | 1 | raygun | energy | - | -
588 | Pomson 6000 | 9 | 0 | drg_pomson | energy | - | -
206 | Grenade Launcher | 4 | 0 | grenadelauncher | grenade | - | -
308 | Loch-n-Load | 4 | 0 | grenadelauncher | grenade | 3 100 103 137 | -
996 | Loose Cannon | 4 | 0 | cannon | grenade | 103 | -
1151 | Iron Bomber | 4 | 0 | grenadelauncher | grenade | 100 | -
207 | Stickybomb Launcher | 4 | 1 | pipebomblauncher | sticky | - | -
130 | Scottish Resistance | 4 | 1 | pipebomblauncher | sticky | 6 78 | -
1150 | Quickiebomb Launcher | 4 | 1 | pipebomblauncher | sticky | 1 3 | -
208 | Flame Thrower | 7 | 0 | flamethrower | flame | - | -
40 | Backburner | 7 | 0 | flamethrower | flame | - | -
215 | Degreaser | 7 | 0 | flamethrower | flame | 72 199 547 | -
594 | Phlogistinator | 7 | 0 | flamethrower | flame | - | -
1178 | Dragon's Fury | 7 | 0 | rocketlauncher_fireball | flame | 37 | -
39 | Flare Gun | 7 | 1 | flaregun | flare | 25 | -
351 | Detonator | 7 | 1 | flaregun | flare | 1 25 | -
740 | Scorch Shot | 7 | 1 | flaregun | flare | 1 25 | -
595 | Manmelter | 7 | 1 | flaregun_revenge | flare | 103 | ammoSecondary
202 | Minigun | 6 | 0 | minigun | minigun | - | -
41 | Natascha | 6 | 0 | minigun | minigun | 1 86 | -
312 | Brass Beast | 6 | 0 | minigun | minigun | 2 86 183 | -
424 | Tomislav | 6 | 0 | minigun | minigun | 5 87 106 | -
811 | Huo Long Heatmaker | 6 | 0 | minigun | minigun | 1 | -
204 | Syringe Gun | 5 | 0 | syringegun_medic | syringe | - | -
36 | Blutsauger | 5 | 0 | syringegun_medic | syringe | 16 | -
412 | Overdose | 5 | 0 | syringegun_medic | syringe | 1 | -
305 | Crusader's Crossbow | 5 | 0 | crossbow | crossbow | 77 | -
56 | Huntsman | 2 | 0 | compound_bow | bow | 37 | -
201 | Sniper Rifle | 2 | 0 | sniperrifle | sniper | - | -
230 | Sydney Sleeper | 2 | 0 | sniperrifle | sniper | 41 | -
402 | Bazaar Bargain | 2 | 0 | sniperrifle_decap | sniper | - | -
526 | Machina | 2 | 0 | sniperrifle | sniper | - | -
752 | Hitman's Heatmaker | 2 | 0 | sniperrifle | sniper | - | -
1098 | Classic | 2 | 0 | sniperrifle_classic | sniper | - | -
211 | Medi Gun | 5 | 1 | medigun | medigun | - | -
35 | Kritzkrieg | 5 | 1 | medigun | medigun | 10 | -
411 | Quick-Fix | 5 | 1 | medigun | medigun | 8 10 | -
998 | Vaccinator | 5 | 1 | medigun | medigun | 10 | -
195 | Fists | 6 | 2 | fists | fists | - | -
43 | Killing Gloves of Boxing | 6 | 2 | fists | fists | 5 31 | -
239 | Gloves of Running Urgently | 6 | 2 | fists | fists | 772 851 | -
310 | Warrior's Spirit | 6 | 2 | fists | fists | 2 180 | -
331 | Fists of Steel | 6 | 2 | fists | fists | 772 | -
426 | Eviction Notice | 6 | 2 | fists | fists | 1 6 851 | -
656 | Holiday Punch | 6 | 2 | fists | fists | - | -
194 | Knife | 8 | 2 | knife | knife | - | -
225 | Eternal Reward | 8 | 2 | knife | knife | 156 | -
356 | Conniver's Kunai | 8 | 2 | knife | knife | - | -
461 | Big Earner | 8 | 2 | knife | knife | - | -
649 | Spy-cicle | 8 | 2 | knife | knife | - | -
132 | Eyelander | 4 | 2 | sword | sword | - | -
172 | Scotsman's Skullcutter | 4 | 2 | sword | sword | 2 54 | -
327 | Claidheamohmor | 4 | 2 | sword | sword | - | -
404 | Persian Persuader | 4 | 2 | sword | sword | 77 79 | -
357 | Half-Zatoichi | 4 | 2 | katana | sword | 220 | -
357 | Half-Zatoichi | 3 | 2 | katana | sword | 220 | -
190 | Bat | 1 | 2 | bat | melee | - | -
44 | Sandman | 1 | 2 | bat_wood | melee | - | -
221 | Holy Mackerel | 1 | 2 | bat_fish | melee | - | -
317 | Candy Cane | 1 | 2 | bat | melee | 65 | -
325 | Boston Basher | 1 | 2 | bat | melee | 149 | -
349 | Sun-on-a-Stick | 1 | 2 | bat | melee | 1 | -
355 | Fan O'War | 1 | 2 | bat | melee | 1 218 | -
450 | Atomizer | 1 | 2 | bat | melee | 138 773 | -
648 | Wrap Assassin | 1 | 2 | bat_giftwrap | melee | 1 | -
191 | Bottle | 4 | 2 | bottle | melee | - | -
307 | Ullapool Caber | 4 | 2 | stickbomb | melee | 5 773 | -
192 | Fire Axe | 7 | 2 | fireaxe | melee | - | -
38 | Axtinguisher | 7 | 2 | fireaxe | melee | 1 772 | -
153 | Homewrecker | 7 | 2 | fireaxe | melee | 137 138 | -
214 | Powerjack | 7 | 2 | fireaxe | melee | 107 180 | -
326 | Back Scratcher | 7 | 2 | fireaxe | melee | 2 | -
348 | Sharpened Volcano Fragment | 7 | 2 | fireaxe | melee | 1 208 | -
593 | Third Degree | 7 | 2 | fireaxe | melee | - | -
813 | Neon Annihilator | 7 | 2 | breakable_sign | melee | 138 | -
1181 | Hot Hand | 7 | 2 | slap | melee | 1 | -
193 | Kukri | 2 | 2 | club | melee | - | -
171 | Tribalman's Shiv | 2 | 2 | club | melee | 1 149 | -
232 | Bushwacka | 2 | 2 | club | melee | - | -
401 | Shahanshah | 2 | 2 | club | melee | - | -
196 | Shovel | 3 | 2 | shovel | melee | - | -
128 | Equalizer | 3 | 2 | shovel | melee | - | -
154 | Pain Train | 3 | 2 | shovel | melee | 67 | -
416 | Market Gardener | 3 | 2 | shovel | melee | 5 | -
447 | Disciplinary Action | 3 | 2 | shovel | melee | 1 | -
775 | Escape Plan | 3 | 2 | shovel | melee | - | -
197 | Wrench | 9 | 2 | wrench | melee | - | -
142 | Gunslinger | 9 | 2 | robot_arm | melee | - | -
155 | Southern Hospitality | 9 | 2 | wrench | melee | 61 149 | -
329 | Jag | 9 | 2 | wrench | melee | 1 6 775 | -
589 | Eureka Effect | 9 | 2 | wrench | melee | - | -
198 | Bonesaw | 5 | 2 | bonesaw | melee | - | -
37 | Ubersaw | 5 | 2 | bonesaw | melee | 5 | -
173 | Vita-Saw | 5 | 2 | bonesaw | melee | - | -
304 | Amputator | 5 | 2 | bonesaw | melee | 1 57 | -
413 | Solemn Vow | 5 | 2 | bonesaw | melee | 5 | -
`;

export interface PoolWeapon {
	/** TFClassType 1..9. */
	classType: number;
	defindex: number;
	/** The weapon entity the class holds ("tf_weapon_minigun"). */
	entityClass: string;
	kind: WeaponKind;
	name: string;
	/** Attributes the TF2 weapon already has. */
	own: readonly number[];
	/** 0 primary, 1 secondary, 2 melee. */
	slot: number;
	/** Stat groups that do nothing on it. */
	without: readonly string[];
}

const words = (field: string | undefined): string[] =>
	!field || field === "-" ? [] : field.split(" ");

function weaponOf(line: string): PoolWeapon {
	const [defindex, name, classType, slot, entity, kindName, own, without] =
		line.split(" | ");
	const kind = WEAPON_KINDS.find((known) => known === kindName);
	if (!(kind && name && entity)) {
		throw new Error(`random weapon line cannot be read: ${line}`);
	}
	return {
		classType: Number(classType),
		defindex: Number(defindex),
		entityClass: `tf_weapon_${entity}`,
		kind,
		name,
		own: words(own).map(Number),
		slot: Number(slot),
		without: words(without),
	};
}

export const WEAPON_POOL: readonly PoolWeapon[] = WEAPONS.trim()
	.split("\n")
	.map(weaponOf);

const NAMES = new Map(
	WEAPON_POOL.map(({ defindex, name }) => [defindex, name])
);

/** "Rocket Launcher": the plain name of a weapon in the pool. */
export const poolWeaponName = (defindex: number): string | undefined =>
	NAMES.get(defindex);
