// The store items of the community titles (#192): the list the owners keep.
// Reads only; ./community-titles.ts gives, takes and adds them.
import { titleText } from "@hype/contracts/player-titles";
import { cleanItemName, type mongoose, StoreItemModel } from "@hype/db";

type ObjectId = mongoose.Types.ObjectId;

/** Every community title's key is in this range: "/" comes right after ".". */
const COMMUNITY_KEYS = { $gt: "community.", $lt: "community/" };

export interface CommunityTitleItem {
	_id: ObjectId;
	/** Its colour or gradient. */
	function?: string | null;
	name: string;
	titleKey: string;
}

/** The items of the community titles, by name. */
export async function communityTitleItems(
	session?: mongoose.ClientSession
): Promise<CommunityTitleItem[]> {
	// `$type` as in the partial unique index, so the query can use it.
	return await StoreItemModel.find(
		{ titleKey: { ...COMMUNITY_KEYS, $type: "string" } },
		{ function: 1, name: 1, titleKey: 1 },
		{ session }
	)
		.sort({ name: 1 })
		.lean<CommunityTitleItem[]>();
}

/** The words of a title item as two titles are compared: case and spaces aside. */
export const titleWords = (name: string): string =>
	titleText(cleanItemName(name)).toLowerCase().replace(/\s+/g, " ").trim();
