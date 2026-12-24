// A row of the drops feed keeps the place of its rarity in ITEM_QUALITIES, for
// the "this rarity or higher" filter. Iconic came in just below Titanium
// (#299), so a Titanium row written before that has the place Iconic has now:
// it would count as Iconic and be missing under Titanium. This moves such rows
// up. It looks rows up by the feed's index, and a second run finds none.
import { DROP_HOWS, qualityRankOf } from "@hype/contracts/item-history";
import { ItemDropModel } from "@hype/db";

/** Puts Titanium rows at Iconic's place back on their own. Returns how many. */
export async function fixTitaniumDropRanks(): Promise<number> {
	const { modifiedCount } = await ItemDropModel.updateMany(
		{
			how: { $in: [...DROP_HOWS] },
			notable: { $in: [true, false] },
			quality: "Titanium",
			qualityRank: qualityRankOf("Iconic"),
		},
		{ $set: { qualityRank: qualityRankOf("Titanium") } }
	);
	return modifiedCount;
}
