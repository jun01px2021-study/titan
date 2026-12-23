// The price of an item made from a Workshop submission while its sound is on
// its way to players (#679), and the request that publishes it. Used by every
// place that makes such an item: the accept, the Item Editor, the listing job.
import type { mongoose } from "@hype/db";

import { requestPublish, uploadOf } from "../../workshop/publish/request";
import { itemOf } from "./workshop-place";

interface FileHold {
	/** The price the publishing sets when it is done; null = nothing held. */
	heldPrice: number | null;
	/** The price to list at once: 0 while the item's file is on its way. */
	price: number;
	uploadId: mongoose.Types.ObjectId | null;
}

/**
 * An item with an uploaded sound is not for sale until players can hear it
 * (#679): it is made without a price, and the `workshop-publish` job sets the
 * price once the file is published.
 */
export async function holdForFiles(
	submissionId: string,
	price: number
): Promise<FileHold> {
	const uploadId = await uploadOf(submissionId);
	return uploadId && price > 0
		? { heldPrice: price, price: 0, uploadId }
		: { heldPrice: null, price, uploadId };
}

/** In the transaction that made the item: publish its files. */
export async function requestItemPublish(
	session: mongoose.ClientSession,
	submissionId: string,
	{ heldPrice, uploadId }: Pick<FileHold, "heldPrice" | "uploadId">
): Promise<void> {
	const itemId = await itemOf(submissionId, session);
	if (!itemId) {
		throw new Error("workshop publishing: the store item was not found");
	}
	await requestPublish(session, { heldPrice, itemId, submissionId, uploadId });
}
