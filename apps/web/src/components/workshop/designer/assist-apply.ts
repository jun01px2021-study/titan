/**
 * "Write it for me" (#1176) on the open draft: what an answer changes, how it
 * is taken back, and what it is called. Pure.
 */
import type { AssistFill } from "@hype/contracts/workshop-assist";
import type {
	DesignerKind,
	DesignerKindId,
	DesignerNeeds,
} from "@hype/contracts/workshop-designer";

import type { DesignState } from "./designer-state";
import { decodeTag } from "./tag-model";

/** What it can fill for a kind, for the popup, and an example of an idea. */
export const ASSIST_HELP: Record<
	DesignerNeeds,
	{ example: string; fills: string }
> = {
	color: {
		example: "Fresh mint, like the ice cream",
		fills: "the name, the colour and the description",
	},
	paint: {
		example: "A sunset over Dustbowl, slowly moving",
		fills: "the name, the colours and the description",
	},
	picture: {
		example: "A rubber duck in a Demoman hat",
		fills: "the name and the description. The picture is yours to make",
	},
	piece: {
		example: "Gold and black, for a duelling Spy",
		fills: "the name and the description. The look is yours to make",
	},
	ragdoll: {
		example: "A Medic frozen by his own freezer",
		fills: "the name, the look and the description",
	},
	sound: {
		example: "A goat that screams before every fight",
		fills: "the name and the description. The sound is yours to add",
	},
	tag: {
		example: "A fiery tag for a Pyro main",
		fills: "the tag, its colours and the description",
	},
	"team-colors": {
		example: "Lava for RED, deep sea for BLU",
		fills: "the name, both colours and the description",
	},
	text: {
		example: "Something a grumpy Heavy would say",
		fills: "the name, the text, its colour and the description",
	},
	title: {
		example: "For a Soldier who never touches the ground",
		fills: "the words, their colours and the description",
	},
};

/** The part of the design an answer changes; the description is kept apart. */
export function fillPatch(
	state: DesignState,
	kind: DesignerKind,
	fill: AssistFill
): Partial<DesignState> {
	const patch: Partial<DesignState> = {};
	if (fill.itemName) {
		patch.itemName = fill.itemName;
	}
	if (fill.look) {
		patch.look = fill.look;
	}
	if (fill.dyeRed && fill.dyeBlu) {
		patch.dyeRed = fill.dyeRed;
		patch.dyeBlu = fill.dyeBlu;
	}
	if (fill.spec) {
		patch[kind.needs === "paint" ? "paintSpec" : "titleSpec"] = fill.spec;
	}
	if (kind.needs === "tag" && fill.text && fill.color) {
		const tag = decodeTag(fill.text, fill.color);
		return {
			...patch,
			afterName: fill.afterName ?? state.afterName,
			color: fill.color,
			tagColors: tag.colors,
			tagText: tag.text,
		};
	}
	if (fill.color) {
		patch[kind.needs === "color" ? "color" : "textColor"] = fill.color;
	}
	if (fill.text) {
		patch.texts = { ...state.texts, [kind.id]: fill.text };
	}
	return patch;
}

/**
 * Puts back what an answer changed and nothing else: the lines of other kinds
 * may have been typed since.
 */
export const undoPatch =
	(before: DesignState, patch: Partial<DesignState>, kindId: DesignerKindId) =>
	(old: DesignState): Partial<DesignState> => {
		const back = Object.fromEntries(
			Object.keys(patch).map((key) => [key, before[key as keyof DesignState]])
		) as Partial<DesignState>;
		return patch.texts
			? { ...back, texts: { ...old.texts, [kindId]: before.texts[kindId] } }
			: back;
	};

/** "text, colours, description": what an answer really filled. */
export function filledParts(kind: DesignerKind, fill: AssistFill): string {
	const parts = [
		fill.itemName && "name",
		fill.text && (kind.needs === "tag" ? "tag" : "text"),
		fill.color && kind.needs !== "tag" && "colour",
		(fill.spec || fill.dyeRed) && "colours",
		fill.look && "look",
		fill.description && "description",
	];
	return parts.filter(Boolean).join(", ");
}
