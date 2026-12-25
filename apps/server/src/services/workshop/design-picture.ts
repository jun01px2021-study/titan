// A Trail, an Emote or a Badge sent to the Workshop from the Item Designer
// (#1630). The designer uploads the finished picture like any other picture of
// the player and sends its id. It is checked here: the sender's own, still, and
// a square of a size the game can show. A Trail's or an Emote's game files are
// made from it when staff accept it (./publish/picture-file.ts).
import {
	DESIGN_PICTURE_ID,
	DESIGN_PICTURE_MAX,
	DESIGN_PICTURE_MIN,
	type DesignerKind,
	soundFunctionName,
} from "@hype/contracts/workshop-designer";
import type { DesignInput } from "@hype/contracts/workshop-designs";

import { ownStillPicture } from "../flair/own-picture";
import { mediaBucket, UPLOADS_PREFIX } from "../media/storage";
import { type Actor, WorkshopError } from "./common";
import { blankDesign, type DesignRecord } from "./design-record";

/** The address of a design's picture; "" for none, or without a bucket. */
export const designPictureUrl = (id: string): string =>
	id ? (mediaBucket()?.publicUrl(`${UPLOADS_PREFIX}${id}.webp`) ?? "") : "";

export async function designedPicture(
	actor: Actor,
	kind: DesignerKind,
	{ picture = "" }: DesignInput,
	itemName: string
): Promise<DesignRecord> {
	const own = DESIGN_PICTURE_ID.test(picture)
		? await ownStillPicture(actor.id, picture)
		: null;
	if (!own) {
		throw new WorkshopError(
			422,
			"DESIGN_PICTURE_REQUIRED",
			`Make the picture of the ${kind.label} first`
		);
	}
	const { height, width } = own;
	if (
		width !== height ||
		width < DESIGN_PICTURE_MIN ||
		width > DESIGN_PICTURE_MAX
	) {
		throw new WorkshopError(
			422,
			"DESIGN_PICTURE_SIZE",
			`The picture has to be a square of ${DESIGN_PICTURE_MIN} to ${DESIGN_PICTURE_MAX} pixels`
		);
	}
	return {
		...blankDesign(kind.id),
		picture,
		// The name of its files in the game; a Badge has none.
		soundName: kind.picture?.folder ? soundFunctionName(itemName, picture) : "",
	};
}
