// The feed filter a player saved (#1707), one per account, so it is the same
// on every device.
import { cleanFeedChoice, type FeedChoice } from "@hype/contracts/feed-kinds";
import { FeedFilterModel, mongoose } from "@hype/db";

const owner = (userId: string) => ({
	userId: new mongoose.Types.ObjectId(userId),
});

/** The saved filter; the one that filters nothing for who never saved one. */
export async function readFeedChoice(userId: string): Promise<FeedChoice> {
	const row = await FeedFilterModel.findOne(owner(userId))
		.select({ from: 1, off: 1, rarity: 1 })
		.lean();
	return cleanFeedChoice(row ?? {});
}

/** Replaces the saved filter and answers it as stored. */
export async function saveFeedChoice(
	userId: string,
	choice: Parameters<typeof cleanFeedChoice>[0]
): Promise<FeedChoice> {
	const { from, off, rarity } = cleanFeedChoice(choice);
	await FeedFilterModel.updateOne(
		owner(userId),
		{ $set: { from, off: [...off], rarity, updatedAt: new Date() } },
		{ upsert: true }
	);
	return { from, off, rarity };
}
