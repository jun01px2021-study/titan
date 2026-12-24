// Kills with a Strange weapon of a TF2 loadout (#1886): the game marks such a
// row of `maps.kills` with the weapon's item number. Counted like the kills on
// Strange Titan items (./strange-kills.ts), from the same batch and in the
// event's own transaction, so one batch counts once however often it is sent.
import { type mongoose, ProfileModel, Tf2LoadoutKillsModel } from "@hype/db";
import type { MapKillRow } from "@hype/game-contract";

interface WeaponKills {
	defindex: number;
	kills: number;
	steamId: string;
}

/** Kills per killer and Strange loadout weapon; a suicide is not a kill. */
function killsByWeapon(rows: readonly MapKillRow[]): WeaponKills[] {
	const counts = new Map<string, WeaponKills>();
	for (const { killer, strangeWeapon, victim } of rows) {
		if (
			!killer ||
			strangeWeapon === undefined ||
			killer.steamId === victim.steamId
		) {
			continue;
		}
		const { steamId } = killer;
		const key = `${steamId}:${strangeWeapon}`;
		const kills = (counts.get(key)?.kills ?? 0) + 1;
		counts.set(key, { defindex: strangeWeapon, kills, steamId });
	}
	return [...counts.values()];
}

/** Add the batch's kills to each player's counts. Answers how many counts grew. */
export async function countLoadoutKills(
	rows: readonly MapKillRow[],
	session: mongoose.ClientSession
): Promise<number> {
	const counts = killsByWeapon(rows);
	if (counts.length === 0) {
		return 0;
	}
	const profiles = await ProfileModel.find(
		{ steamId: { $in: [...new Set(counts.map(({ steamId }) => steamId))] } },
		{ steamId: 1, userId: 1 },
		{ session }
	).lean();
	const users = new Map(profiles.map((row) => [row.steamId, row.userId]));
	const updates = counts.flatMap(({ defindex, kills, steamId }) => {
		const userId = users.get(steamId);
		return userId
			? [
					{
						updateOne: {
							filter: { defindex, userId },
							update: { $inc: { kills } },
							upsert: true,
						},
					},
				]
			: [];
	});
	if (updates.length > 0) {
		await Tf2LoadoutKillsModel.bulkWrite(updates, { session });
	}
	return updates.length;
}
