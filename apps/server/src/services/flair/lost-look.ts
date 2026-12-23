// A look comes off when its last copy leaves the player's inventory (#933):
// sold, traded, listed, wrapped, staked or refunded. `pruneLoadout`
// (../inventory/loadout.ts) calls this wherever it unequips the in-game
// loadout, inside the same transaction. Earned Flair has no copy and stays.
import { cleanLoadout, FLAIR_KINDS } from "@hype/contracts/flair-catalog";
import { siteItemLegacyId } from "@hype/contracts/site-items";
import { type mongoose, ProfileModel } from "@hype/db";

import { ownedSoldFlair } from "./ownership";

/** Take off every sold Flair item the player no longer owns; how many. */
export async function takeOffLostLook(
	userId: mongoose.Types.ObjectId | string,
	session?: mongoose.ClientSession
): Promise<number> {
	const profile = await ProfileModel.findOne(
		{ userId },
		{ flair: 1, steamId: 1 },
		{ session }
	).lean<{ flair?: unknown; steamId?: string }>();
	const loadout = cleanLoadout(profile?.flair);
	const worn = FLAIR_KINDS.flatMap((kind) => {
		const id = loadout[kind];
		return id && siteItemLegacyId({ id, source: "flair" }) !== null
			? [{ id, kind }]
			: [];
	});
	if (worn.length === 0) {
		return 0;
	}
	const owned = await ownedSoldFlair(
		{ steamId: profile?.steamId ?? "", userId },
		worn.map(({ id }) => id),
		session
	);
	const lost = worn.filter(({ id }) => !owned.has(id));
	if (lost.length > 0) {
		await ProfileModel.updateOne(
			{ userId },
			{
				$unset: Object.fromEntries(
					lost.map(({ kind }) => [`flair.${kind}`, 1])
				),
			},
			{ session }
		);
	}
	return lost.length;
}
