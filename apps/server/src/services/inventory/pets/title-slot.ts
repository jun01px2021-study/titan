// Which pet a pet title is on (#1949): `InventoryItem.onPet` of the title, so
// the title stays in its owner's inventory and one copy is on one pet. A title
// counts only while the same player has both, and neither is wrapped.
import { InventoryItemModel, type mongoose } from "@hype/db";

import { takePetTitlesOff } from "../item-gateway-pet";
import { NOT_WRAPPED } from "../wrapped";

type Id = string | mongoose.Types.ObjectId;

/** Titles on a pet; `$type` as in the partial index, so a query can use it. */
export const ON_A_PET = { $type: "objectId" as const };

/**
 * Take every pet title off whose pet its owner no longer has, or has as a
 * wrapped present, and every wrapped title. Returns how many. Part of
 * `pruneLoadout`, which every path that takes a copy away calls in its own
 * transaction: a pet that is traded away leaves its title behind.
 */
export async function takeOffLostPetTitles(
	userId: Id,
	session?: mongoose.ClientSession
): Promise<number> {
	const titles = await InventoryItemModel.find(
		{ onPet: ON_A_PET, userId },
		{ onPet: 1, wrap: 1 },
		{ session }
	).lean();
	if (titles.length === 0) {
		return 0;
	}
	const kept = new Set(
		(
			await InventoryItemModel.distinct(
				"_id",
				{
					_id: { $in: titles.flatMap(({ onPet }) => onPet ?? []) },
					userId,
					...NOT_WRAPPED,
				},
				{ session }
			)
		).map(String)
	);
	const loose = titles.filter(
		({ onPet, wrap }) => wrap || !kept.has(String(onPet))
	);
	if (loose.length === 0) {
		return 0;
	}
	return await takePetTitlesOff(
		loose.map(({ _id }) => _id),
		userId,
		session
	);
}
