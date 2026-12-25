// The names the item schema gives the stock weapons (#1303). An
// ItemAttributes block names a robot's stock weapon this way.

const NAMES: readonly string[] = [
	"BAT",
	"BOTTLE",
	"FIREAXE",
	"CLUB",
	"KNIFE",
	"FISTS",
	"SHOVEL",
	"WRENCH",
	"BONESAW",
	"SHOTGUN_PRIMARY",
	"SHOTGUN_SOLDIER",
	"SHOTGUN_HWG",
	"SHOTGUN_PYRO",
	"SCATTERGUN",
	"SNIPERRIFLE",
	"MINIGUN",
	"SMG",
	"SYRINGEGUN_MEDIC",
	"ROCKETLAUNCHER",
	"GRENADELAUNCHER",
	"PIPEBOMBLAUNCHER",
	"FLAMETHROWER",
	"PISTOL",
	"PISTOL_SCOUT",
	"REVOLVER",
	"PDA_ENGINEER_BUILD",
	"PDA_ENGINEER_DESTROY",
	"PDA_SPY",
	"BUILDER",
	"MEDIGUN",
	"INVIS",
];

const PREFIX = "TF_WEAPON_";

/** The schema name of a stock weapon by its definition index, 0 to 30. */
export function stockWeaponName(defindex: number): string | null {
	const name = NAMES[defindex];
	return name ? `${PREFIX}${name}` : null;
}

/** The definition index of a stock weapon by its schema name. */
export function stockWeaponIndex(name: string): number | null {
	const upper = name.trim().toUpperCase();
	const at = upper.startsWith(PREFIX)
		? NAMES.indexOf(upper.slice(PREFIX.length))
		: -1;
	return at === -1 ? null : at;
}

/** The stock weapons first, as every robot carries them; the rest keep their
 * order. */
export function stockFirst<T extends { written: string }>(
	items: readonly T[]
): T[] {
	const isStock = ({ written }: T) => stockWeaponIndex(written) !== null;
	return [...items.filter(isStock), ...items.filter((item) => !isStock(item))];
}
