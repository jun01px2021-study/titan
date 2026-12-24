// The text of every EXP pack says that its levels give no level rewards
// (#1938), so a player reads it before buying or using one.
import { EXP_PACK_NOTE } from "@hype/contracts/exp-pack";
import { StoreItemModel } from "@hype/db";

import { invalidateStoreCatalog } from "./catalog-cache";

const EXP_PACK_FUNCTION = /^Item_EXPPack\d{1,9}$/i;
/** The store's own texts end with this line; the note goes below it. */
const ENDS_WITH_XP = /On Use: [\d,]+ XP\s*$/;

/**
 * Adds the note to the packs whose text ends with "On Use: … XP". A pack that
 * has it, or a text staff wrote differently, stays. Returns how many changed.
 */
export async function fixExpPackText(): Promise<number> {
	const { modifiedCount } = await StoreItemModel.updateMany(
		{ description: ENDS_WITH_XP, function: EXP_PACK_FUNCTION },
		[
			{
				$set: {
					description: {
						$concat: [
							{ $rtrim: { input: "$description" } },
							`\n${EXP_PACK_NOTE}`,
						],
					},
				},
			},
		],
		{ updatePipeline: true }
	);
	if (modifiedCount > 0) {
		invalidateStoreCatalog();
	}
	return modifiedCount;
}
