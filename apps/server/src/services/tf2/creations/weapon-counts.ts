// What a player's Strange loadout items counted on Titan's servers, for the
// site's item cards (#1911). The game writes it: kills with `maps.kills`, parts
// and an item's own counters with `items.loadout.count` (services/game).
// `type` is TF2's number (@hype/contracts strange-parts, strange-counters).

import type { WeaponCounts } from "@hype/contracts/tf2-creations/active";
import { type mongoose, Tf2LoadoutKillsModel } from "@hype/db";

interface CountedWeapon {
	counts?: Record<string, number>;
	defindex: number;
	kills: number;
}

export async function weaponCounts(
	userId: string | mongoose.Types.ObjectId
): Promise<WeaponCounts> {
	const rows = await Tf2LoadoutKillsModel.find(
		{ userId },
		{ counts: 1, defindex: 1, kills: 1 }
	)
		.sort({ defindex: 1 })
		.lean<CountedWeapon[]>();
	return {
		weapons: rows.map(({ counts, defindex, kills }) => ({
			defindex,
			kills,
			parts: Object.entries(counts ?? {}).map(([type, count]) => ({
				count,
				type: Number(type),
			})),
		})),
	};
}
