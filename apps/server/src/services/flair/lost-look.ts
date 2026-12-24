// A look comes off when its last copy leaves the player's inventory (#933):
// sold, traded, listed, wrapped, staked or refunded. `pruneLoadout`
// (../inventory/loadout.ts) calls this wherever it unequips the in-game
// loadout, inside the same transaction. A medal has no copy and stays.
// A theme that leaves brings back the pieces it covered (#1616). A member's
// own theme (#1783) stays on without the sold part, on the website too (#1947).
import { cleanLoadout, FLAIR_KINDS } from "@hype/contracts/flair-catalog";
import { isMadePieceId } from "@hype/contracts/flair-piece-id";
import { siteItemLegacyId } from "@hype/contracts/site-items";
import { type mongoose, ProfileModel } from "@hype/db";

import { itemsOfLook, keepOwned } from "./own-theme/parts";
import { ownedSoldFlair } from "./ownership";
import { takeOffUpdate } from "./take-off";

/**
 * A look with a store item: owned by copy, or by a row not turned into one. One
 * from the Workshop (#1630) is always an item.
 */
const isSold = (id: string): boolean =>
	isMadePieceId(id) || siteItemLegacyId({ id, source: "flair" }) !== null;

/** The copies of a member's own designs a loadout can hold. */
const DESIGN_COPIES = ["own", "siteOwn"] as const;

/** Take off every Flair item with a store item the player no longer owns; how many. */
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
		return id && isSold(id) ? [{ id, kind }] : [];
	});
	const designs = DESIGN_COPIES.flatMap((copy) => {
		const look = loadout[copy]?.look;
		return look ? [{ copy, look }] : [];
	});
	const used = designs.flatMap(({ look }) => itemsOfLook(look).filter(isSold));
	if (worn.length + used.length === 0) {
		return 0;
	}
	const owned = await ownedSoldFlair(
		{ steamId: profile?.steamId ?? "", userId },
		[...worn.map(({ id }) => id), ...used],
		session
	);
	const lost = worn.filter(({ id }) => !owned.has(id));
	const left = designs
		.map(({ copy, look }) => ({
			copy,
			...keepOwned(look, (id) => !isSold(id) || owned.has(id)),
		}))
		.filter(({ dropped }) => dropped.length > 0);
	const redone = left.reduce((sum, { dropped }) => sum + dropped.length, 0);
	if (lost.length + redone > 0) {
		await ProfileModel.updateOne(
			{ userId },
			{
				...(lost.length > 0 && takeOffUpdate(lost.map(({ kind }) => kind))),
				...(redone > 0 && {
					$set: Object.fromEntries(
						left.map(({ copy, look }) => [`flair.${copy}.look`, look])
					),
				}),
			},
			{ session }
		);
	}
	return lost.length + redone;
}
