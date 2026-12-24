// A nameplate, avatar frame or name style sent to the Workshop from the Item
// Designer (#1630). The designer sends the look as the id its item will have
// ("plate-made:1..."), which holds the whole design. It is checked like a design
// a player keeps (../flair/pieces/check.ts): its picture is the sender's own
// upload, and the name's colours can be read. Titan+ is not needed for this.
import { idOfPiece, pieceOfId } from "@hype/contracts/flair-piece";
import { isMadePieceId } from "@hype/contracts/flair-piece-id";
import type { DesignerKind } from "@hype/contracts/workshop-designer";
import type { DesignInput } from "@hype/contracts/workshop-designs";

import { checkedPiece } from "../flair/pieces/check";
import { type Actor, WorkshopError } from "./common";
import { blankDesign, type DesignRecord } from "./design-record";

export async function designedLook(
	actor: Actor,
	kind: DesignerKind,
	{ look }: DesignInput
): Promise<DesignRecord> {
	const sent = isMadePieceId(look) ? pieceOfId(look) : null;
	if (!sent || sent.kind !== kind.piece) {
		throw new WorkshopError(
			422,
			"DESIGN_LOOK_REQUIRED",
			`Design the ${kind.label} first`
		);
	}
	const kept = await checkedPiece(actor.id, sent);
	return { ...blankDesign(kind.id), look: idOfPiece(kept, true) };
}
