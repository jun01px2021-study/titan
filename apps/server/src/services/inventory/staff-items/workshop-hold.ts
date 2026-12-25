// The price of an item made from a Workshop submission while its sound or
// sprite is on its way to players (#679), and the request that publishes it.
// Used by every place that makes such an item: the accept, the Item Editor, the
// listing job.
import type { mongoose } from "@hype/db";

import { filesOf, requestPublish } from "../../workshop/publish/request";
import { itemOf } from "./workshop-place";

interface FileHold {
	/** The price the publishing sets when it is done; null = nothing held. */
	heldPrice: number | null;
	/** The uploaded picture its game files are made from; "" without one. */
	picture: string;
	/** The price to list at once: 0 while the item's file is on its way. */
	price: number;
	uploadId: mongoose.Types.ObjectId | null;
}

/**
 * An item with an uploaded sound is not for sale until players can hear it
 * (#679), nor a Trail or an Emote until they can see it (#1630): it is made
 * without a price, and the `workshop-publish` job sets the price once the files
 * are published.
 */
export async function holdForFiles(
	submissionId: string,
	price: number
): Promise<FileHold> {
	const files = await filesOf(submissionId);
	return (files.uploadId || files.picture) && price > 0
		? { ...files, heldPrice: price, price: 0 }
		: { ...files, heldPrice: null, price };
}

/** In the transaction that made the item: publish its files. */
export async function requestItemPublish(
	session: mongoose.ClientSession,
	submissionId: string,
	{
		heldPrice,
		picture,
		uploadId,
	}: Pick<FileHold, "heldPrice" | "picture" | "uploadId">
): Promise<void> {
	const itemId = await itemOf(submissionId, session);
	if (!itemId) {
		throw new Error("workshop publishing: the store item was not found");
	}
	await requestPublish(session, {
		heldPrice,
		itemId,
		picture,
		submissionId,
		uploadId,
	});
}
