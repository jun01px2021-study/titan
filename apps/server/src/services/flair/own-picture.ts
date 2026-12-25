// A picture in something a player designs (their own theme #1783; a nameplate or
// avatar frame, a trail, an emote or a badge #1630) is always one of their own
// still uploads, which passed the upload checks (services/media). A design
// names it by its id only.
import { MediaUploadModel, type mongoose } from "@hype/db";

import { mediaBucket, UPLOADS_PREFIX } from "../media/storage";

/** The player's own still upload: its row, address and size, or null. */
export async function ownStillPicture(
	userId: mongoose.Types.ObjectId | string,
	uploadId: string
): Promise<{
	height: number;
	rowId: mongoose.Types.ObjectId;
	url: string;
	width: number;
} | null> {
	const bucket = mediaBucket();
	if (!bucket) {
		return null;
	}
	const row = await MediaUploadModel.findOne({
		animated: false,
		key: `${UPLOADS_PREFIX}${uploadId}.webp`,
		removedAt: { $exists: false },
		userId,
	})
		.select({ height: 1, key: 1, width: 1 })
		.lean<{
			_id: mongoose.Types.ObjectId;
			height: number;
			key: string;
			width: number;
		}>();
	return (
		row && {
			height: row.height,
			rowId: row._id,
			url: bucket.publicUrl(row.key),
			width: row.width,
		}
	);
}
