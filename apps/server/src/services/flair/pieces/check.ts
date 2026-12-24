// A nameplate, avatar frame or name style as the Item Designer sends it (#1630),
// turned into one we keep: the name's colours can be read, and the picture is
// the player's own upload. Used for the designs a player keeps (./pieces.ts) and
// for the ones they send to the Workshop (services/workshop/design-piece.ts).
import {
	type FlairPiece,
	PIECE_PICTURE_MIN_WIDTH,
	uploadOfPiece,
} from "@hype/contracts/flair-piece";
import {
	finishPiece,
	isOfferedPiece,
} from "@hype/contracts/flair-piece-options";
import type { mongoose } from "@hype/db";

import { ownStillPicture } from "../own-picture";
import { pictureNotFound, pictureTooSmall, pieceNotOffered } from "./errors";

/** The design as it is kept. Throws when a part of it may not be used. */
export async function checkedPiece(
	userId: mongoose.Types.ObjectId | string,
	sent: FlairPiece
): Promise<FlairPiece> {
	if (!isOfferedPiece(sent)) {
		throw pieceNotOffered();
	}
	const upload = uploadOfPiece(sent);
	if (upload && sent.kind !== "nameStyle") {
		const picture = await ownStillPicture(userId, upload);
		if (!picture) {
			throw pictureNotFound();
		}
		if (picture.width < PIECE_PICTURE_MIN_WIDTH[sent.kind]) {
			throw pictureTooSmall(sent.kind);
		}
	}
	return finishPiece(sent);
}
