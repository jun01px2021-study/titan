// How many players wear each TF2 item on Titan's servers (#1910), for the
// "Most worn" order of the item picker. A player counts once per item, however
// many presets and classes they wear it in.

import type { WornItems } from "@hype/contracts/tf2-creations/active";
import { Tf2ActiveLoadoutModel, Tf2CreationModel } from "@hype/db";

import { cached, STALE_MS } from "../../stats/cache";

export const WORN_ITEMS_KEY = "tf2:worn-items";
export const WORN_ITEMS_TTL_MS = 10 * 60_000;
/** More than the picker can show for one class. */
const MAX_ITEMS = 2000;

async function countWorn(): Promise<WornItems> {
	const rows = await Tf2ActiveLoadoutModel.aggregate<{
		_id: number;
		players: number;
	}>([
		{ $group: { _id: { creation: "$creationId", user: "$userId" } } },
		{
			$lookup: {
				as: "loadout",
				foreignField: "_id",
				from: Tf2CreationModel.collection.name,
				localField: "_id.creation",
				pipeline: [{ $project: { "payload.items.defindex": 1 } }],
			},
		},
		{ $unwind: "$loadout" },
		{ $unwind: "$loadout.payload.items" },
		{
			$group: {
				_id: {
					item: "$loadout.payload.items.defindex",
					user: "$_id.user",
				},
			},
		},
		{ $group: { _id: "$_id.item", players: { $sum: 1 } } },
		{ $sort: { players: -1, _id: 1 } },
		{ $limit: MAX_ITEMS },
	]);
	return {
		items: rows.map(({ _id, players }) => ({ defindex: _id, players })),
	};
}

export const wornItems = (): Promise<WornItems> =>
	cached(WORN_ITEMS_KEY, WORN_ITEMS_TTL_MS, countWorn, STALE_MS);
