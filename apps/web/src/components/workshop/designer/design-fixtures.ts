// One finished design of every kind of the Item Designer, for the unit test of
// what staff see and for the staff walk (not imported by app code). A kind
// added to DESIGNER_KINDS gets its design here by itself.

import { idOfPiece } from "@hype/contracts/flair-piece";
import { PIECE_START } from "@hype/contracts/flair-piece-options";
import {
	DESIGNER_KINDS,
	type DesignerKind,
} from "@hype/contracts/workshop-designer";
import type { DesignInput } from "@hype/contracts/workshop-designs";

const COLOR = "4bdeff";
const GRADIENT = "sweep 7 ff5e62 ffb347";
/** What a player reads of the sample Name Tag, which has two colours. */
export const TAG_WORDS = "The Unkillable";

/** A line the game takes for a text kind, within its limits. */
function lineOf({ text }: DesignerKind): string {
	if (!text) {
		return "";
	}
	if (text.placeholders.includes("name")) {
		return text.placeholders.includes("team")
			? "{name} fights for {team}"
			: "{name} waves at everyone";
	}
	if (text.maxLength <= 3) {
		return "»";
	}
	return text.maxLength <= 10 ? "GHOST" : "Rocket Jumper";
}

/** The id of a picture; the staff walk gives its senders one of their own. */
const PICTURE = "5a".repeat(16);

/** What a player sends in; a sound kind also needs its `uploadId`. */
export function sampleDesign(kind: DesignerKind): DesignInput {
	const { id, needs, piece, title } = kind;
	switch (needs) {
		case "tag":
			return {
				color: "ffd700",
				kind: id,
				tagText: `The #${COLOR}Unkillable`,
			};
		case "team-colors":
			return { dyeBlu: "8fd3ff", dyeRed: "ff9d8f", kind: id };
		case "text":
			return { color: COLOR, kind: id, tagText: lineOf(kind) };
		case "title":
			return title?.gradient
				? { gradient: GRADIENT, kind: id, tagText: "Walk Captain" }
				: { color: COLOR, kind: id, tagText: "Walk Captain" };
		case "paint":
			return { gradient: GRADIENT, kind: id };
		case "ragdoll":
			return { kind: id, look: "Gold" };
		case "piece":
			return {
				kind: id,
				look: piece ? idOfPiece(PIECE_START[piece], true) : "",
			};
		case "picture":
			return { kind: id, picture: PICTURE };
		case "color":
			return { color: COLOR, kind: id };
		default:
			return { kind: id };
	}
}

/** Seconds of a clip the kind takes. */
export const sampleSeconds = ({ minSeconds = 0 }: DesignerKind): number =>
	Math.max(1, minSeconds + 0.2);

export const SAMPLE_DESIGNS = DESIGNER_KINDS.map((kind) => ({
	design: sampleDesign(kind),
	kind,
}));
