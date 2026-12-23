// The TF2 picture of every weapon in the balance lists (#1785), from the item
// data that titan.tf serves and keeps up to date.
//
// `bun run balance:pictures` writes apps/web/src/lib/balance/weapon-pictures.json.
// Run it when a list gets a new weapon: weapon-picture.test.ts beside that
// file fails until the weapon has a picture.
import { writeFileSync } from "node:fs";
import { join } from "node:path";

import { balanceBase } from "../../packages/contracts/src/balance/base";
import { BALANCE_LIST_IDS } from "../../packages/contracts/src/balance/lists";

const DATA = "https://titan.tf/api/tf2-data/files";
const OUT = join(
	import.meta.dir,
	"../../apps/web/src/lib/balance/weapon-pictures.json"
);
const CLASSES = [
	"scout",
	"soldier",
	"pyro",
	"demoman",
	"heavy",
	"engineer",
	"medic",
	"sniper",
	"spy",
] as const;

/** The item that stands for a weapon class: its stock or first weapon. */
const CLASS_ITEMS: Readonly<Record<string, number>> = {
	saxxy: 264,
	tf_weapon_bat: 0,
	tf_weapon_bonesaw: 8,
	tf_weapon_bottle: 1,
	tf_weapon_buff_item: 129,
	tf_weapon_builder: 736,
	tf_weapon_club: 3,
	tf_weapon_compound_bow: 56,
	tf_weapon_fireaxe: 2,
	tf_weapon_fists: 5,
	tf_weapon_flamethrower: 21,
	tf_weapon_flaregun: 39,
	tf_weapon_grenadelauncher: 19,
	tf_weapon_invis: 30,
	tf_weapon_jar: 58,
	tf_weapon_jar_milk: 222,
	tf_weapon_knife: 4,
	tf_weapon_lunchbox: 42,
	tf_weapon_lunchbox_drink: 46,
	tf_weapon_medigun: 29,
	tf_weapon_minigun: 15,
	tf_weapon_pda_engineer_build: 25,
	tf_weapon_pipebomblauncher: 20,
	tf_weapon_pistol: 23,
	tf_weapon_revolver: 24,
	tf_weapon_rocketlauncher: 18,
	tf_weapon_sapper: 735,
	tf_weapon_scattergun: 13,
	tf_weapon_shotgun: 9,
	tf_weapon_shovel: 6,
	tf_weapon_smg: 16,
	tf_weapon_sniperrifle: 14,
	tf_weapon_sword: 132,
	tf_weapon_syringegun_medic: 17,
	tf_weapon_wrench: 7,
};

interface ItemFile {
	/** By item id; `i` is the backpack picture. */
	items: Record<string, { i: string }>;
}

async function pictures(): Promise<Map<string, string>> {
	const files = await Promise.all(
		CLASSES.map(async (name) => {
			const answer = await fetch(`${DATA}/items-${name}.json`);
			if (!answer.ok) {
				throw new Error(`items-${name}.json: ${answer.status}`);
			}
			return (await answer.json()) as ItemFile;
		})
	);
	return new Map(
		files.flatMap(({ items }) =>
			Object.entries(items).map(([id, { i }]) => [id, i] as const)
		)
	);
}

if (import.meta.main) {
	const byItem = await pictures();
	const ids = new Set(
		BALANCE_LIST_IDS.flatMap((list) => balanceBase(list).map(({ id }) => id))
	);
	const found: Record<string, string> = {};
	for (const id of [...ids].sort()) {
		const picture = byItem.get(String(CLASS_ITEMS[id] ?? id));
		if (picture) {
			found[id] = picture;
		} else {
			console.warn(`No picture of ${id}`);
		}
	}
	writeFileSync(OUT, `${JSON.stringify(found, null, 2)}\n`);
}
