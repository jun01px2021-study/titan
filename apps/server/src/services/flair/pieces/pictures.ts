// The pictures in nameplates and avatar frames players designed (#1630): which
// one a design shows, their clean-up when the account goes, and what a visitor
// can report. Apart from ./pieces so account deletion and the reports can use it
// without the rest. A picture that was removed (by the player, or by staff after
// a report) needs no change here: the design draws nothing in its place. One in
// a Workshop item is only removed by staff (services/media/workshop-use.ts).
import { pieceOfId, uploadOfPiece } from "@hype/contracts/flair-piece";
import { isOwnPieceId, PIECE_KINDS } from "@hype/contracts/flair-piece-id";
import { LookPieceModel, type mongoose, ProfileModel } from "@hype/db";

import { mediaBucket, UPLOADS_PREFIX } from "../../media/storage";
import { removeUnusedPictures } from "../../social/draft-pictures";
import { type FlairRow, wornFlair } from "../ref";

/** The address of the picture in a design, if it has one and there is a bucket. */
export function picturesOf(id: string): string[] {
	const upload = uploadOfPiece(pieceOfId(id));
	const url =
		upload && mediaBucket()?.publicUrl(`${UPLOADS_PREFIX}${upload}.webp`);
	return url ? [url] : [];
}

/** Account deletion: every design of the player, then their unused pictures. */
export async function erasePieces(
	userId: mongoose.Types.ObjectId
): Promise<number> {
	const rows = await LookPieceModel.find({ userId })
		.select({ piece: 1 })
		.lean<{ piece: string }[]>();
	const { deletedCount } = await LookPieceModel.deleteMany({ userId });
	await removeUnusedPictures(
		userId,
		rows.flatMap(({ piece }) => picturesOf(piece))
	);
	return deletedCount;
}

/**
 * What a visitor can report: the pictures in the player's own designs, only
 * while they are worn and show, because that is the only time a visitor sees
 * them. Null when there is none.
 */
export async function reportedLook(
	steamId: string
): Promise<{ pictures: string[]; steamId: string } | null> {
	const profile = await ProfileModel.findOne(
		{ steamId },
		{ flair: 1, plusUntil: 1 }
	).lean<FlairRow>();
	const worn = wornFlair(profile);
	const pictures = PIECE_KINDS.flatMap((kind) => {
		const id = worn[kind];
		return id && isOwnPieceId(id) ? picturesOf(id) : [];
	});
	return pictures.length > 0 ? { pictures, steamId } : null;
}
