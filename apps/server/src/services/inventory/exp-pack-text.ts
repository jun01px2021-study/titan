// The text of every EXP pack says that boosts don't apply to it (#2050) and
// that its levels give no level rewards (#1938), so a player reads it before
// buying or using one.
import { EXP_PACK_NOTE } from "@hype/contracts/exp-pack";
import { StoreItemModel } from "@hype/db";

import { invalidateStoreCatalog } from "./catalog-cache";

const EXP_PACK_FUNCTION = /^Item_EXPPack\d{1,9}$/i;
/** The note of #1938, before it named the boosts. */
const OLD_NOTE = "Levels from packs don't give level rewards.";
/** The store's own texts end with the XP line, with or without the old note; the note goes below it. */
const NEEDS_NOTE =
	/On Use: [\d,]+ XP\s*(?:Levels from packs don't give level rewards\.\s*)?$/;

/**
 * Adds the note to the packs whose text ends with "On Use: … XP", in place of
 * the old note. A pack that has it, or a text staff wrote differently, stays.
 * Returns how many changed.
 */
export async function fixExpPackText(): Promise<number> {
	const { modifiedCount } = await StoreItemModel.updateMany(
		{ description: NEEDS_NOTE, function: EXP_PACK_FUNCTION },
		[
			{
				$set: {
					description: {
						$concat: [
							{
								$rtrim: {
									input: { $first: { $split: ["$description", OLD_NOTE] } },
								},
							},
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
