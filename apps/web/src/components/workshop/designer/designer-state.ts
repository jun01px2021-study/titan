/**
 * What the Item Designer is editing, and what it turns into: the values a
 * preview reads, what is still missing, and the body of the submission.
 * Pure: the page component holds one of these in state.
 */

import {
	DEATH_RAGDOLL_LOOKS,
	DEATH_RAGDOLL_NAME_PREFIX,
	type DeathRagdollLook,
} from "@hype/contracts/death-ragdolls";
import { normalizeItemText } from "@hype/contracts/item-text-rules";
import { parseTitleGradient } from "@hype/contracts/title-gradient";
import {
	type DesignerKind,
	type DesignerKindId,
	designerKind,
	designFunction,
} from "@hype/contracts/workshop-designer";
import type { DesignInput } from "@hype/contracts/workshop-designs";
import {
	TAG_ITEM_PREFIX,
	TAG_PROBLEM_TEXT,
	tagPlainText,
	tagProblem,
} from "@hype/contracts/workshop-tags";
import {
	textKindColor,
	textProblem,
	textProblemText,
} from "@hype/contracts/workshop-text";
import {
	titleItemName,
	titleLook,
	titleProblem,
	titleProblemText,
} from "@hype/contracts/workshop-titles";

import type { PreviewValues } from "./design-preview";
import { type CharColors, encodeTag } from "./tag-model";

export interface DesignState {
	/** Name Tag: shown after the name. */
	afterName: boolean;
	/** The one colour of a tag, a chat dye or a text kind (6 hex digits). */
	color: string;
	dyeBlu: string;
	dyeRed: string;
	/** The item's name, as typed (Name Tags and titles are named by their text). */
	itemName: string;
	kindId: DesignerKindId;
	/** Death Ragdoll: how the body looks. */
	look: DeathRagdollLook;
	/** Paint Can: "RRGGBB" or a gradient spec, like `titleSpec`. */
	paintSpec: string;
	/** Item quality (the workshop's rarity). */
	quality: string;
	/** Name Tag: one colour per character of `tagText`. */
	tagColors: CharColors;
	/** Name Tag: the text without colour codes. */
	tagText: string;
	/**
	 * The colour of the text kinds and a Building Title (6 hex digits): any
	 * colour that reads on the game's chat box. Kept apart from `color`, the
	 * tag and dye colour.
	 */
	textColor: string;
	/** The line of each text kind and title, kept per kind. */
	texts: Partial<Record<DesignerKindId, string>>;
	/** Title: "RRGGBB" or a gradient spec (contracts/title-gradient). */
	titleSpec: string;
}

/** Id of the editor panel: focus goes there when the design is not finished. */
export const EDITOR_ID = "designer-editor";

export const INITIAL_DESIGN: DesignState = {
	afterName: false,
	color: "4bdeff",
	dyeBlu: "5885a2",
	dyeRed: "b8383b",
	itemName: "",
	kindId: "name-tag",
	look: "Gold",
	paintSpec: "sweep 6 FF6A3D FFB347 FFE08A",
	quality: "Rare",
	tagColors: [],
	tagText: "",
	// Sky, one of the game's quick picks.
	textColor: "4bdeff",
	// A starting line per kind, so the preview shows something at once.
	texts: {
		"building-title": "Dispenser Here",
		"chat-bubble": "Need a hand here!",
		"dead-tag": "RIP",
		"gravestone-message": "I had one job",
		"join-message": "{name} kicked the door in",
		"join-team-message": "{name} now fights for {team}",
		"leave-message": "{name} has left the building",
		"prefix-divider": "»",
		"spectator-tag": "GHOST",
		title: "Rocket Man",
	},
	titleSpec: "sweep 7 4BDEFF FFE27A",
};

/** The line of the current text kind or title. */
export const lineOf = (state: DesignState): string =>
	state.texts[state.kindId] ?? "";

/** A Name Tag's text with its colour codes, a text kind's line or a title. */
export function designText(state: DesignState, kind: DesignerKind): string {
	if (kind.needs === "tag") {
		return encodeTag(state.tagText, state.tagColors, state.color);
	}
	return kind.needs === "text" || kind.needs === "title"
		? normalizeItemText(lineOf(state))
		: "";
}

/** The colour or gradient spec of a Title or a Paint Can, null for the rest. */
function specOf(state: DesignState, kind: DesignerKind): string | null {
	if (kind.needs === "paint") {
		return state.paintSpec;
	}
	return kind.title?.gradient ? state.titleSpec : null;
}

/** The gradient spec of a Title or a Paint Can that has one, else "". */
function kindGradient(state: DesignState, kind: DesignerKind): string {
	const spec = specOf(state, kind);
	return spec && parseTitleGradient(spec) ? spec : "";
}

/**
 * The one colour of the kind: the text colour for a text kind and a Building
 * Title, white for a callout of the game, a gradient's first colour.
 */
export function kindColor(state: DesignState, kind: DesignerKind): string {
	if (kind.fixedColor) {
		return kind.fixedColor;
	}
	const spec = specOf(state, kind);
	if (spec !== null) {
		return (parseTitleGradient(spec)?.stops[0] ?? spec).toLowerCase();
	}
	return kind.needs === "text" || kind.needs === "title"
		? state.textColor
		: state.color;
}

/**
 * The colour the item's picture is painted in: one hex, `red,blu` for a Name
 * Dye, or a Title's gradient spec. For a state's preview values and for a
 * stored design.
 */
export const artColorOf = (
	kind: DesignerKind,
	v: Pick<PreviewValues, "color" | "dyeBlu" | "dyeRed" | "gradient">
): string =>
	kind.needs === "team-colors"
		? `${v.dyeRed},${v.dyeBlu}`
		: v.gradient || v.color;

export const previewValues = (
	state: DesignState,
	kind: DesignerKind
): PreviewValues => ({
	color: kindColor(state, kind),
	dyeBlu: state.dyeBlu,
	dyeRed: state.dyeRed,
	gradient: kindGradient(state, kind),
	look: kind.needs === "ragdoll" ? state.look : "",
	tagAfterName: state.afterName,
	tagText: designText(state, kind),
});

/** A name offered while the player has not typed one. */
export function suggestedName(state: DesignState, kind: DesignerKind): string {
	if (kind.needs === "tag") {
		return `${TAG_ITEM_PREFIX}${tagPlainText(designText(state, kind))}`.trim();
	}
	if (kind.needs === "ragdoll") {
		return `${DEATH_RAGDOLL_NAME_PREFIX}${DEATH_RAGDOLL_LOOKS[state.look]}`;
	}
	const line = lineOf(state).trim();
	if (kind.needs === "title") {
		return line ? titleItemName(kind, designText(state, kind)) : "";
	}
	return kind.needs === "text" && line ? `${kind.label}: ${line}` : "";
}

/** Name Tags and titles: the item is named by its own text. */
export const namesItself = (kind: DesignerKind): boolean =>
	kind.needs === "tag" || kind.needs === "title";

/** The item's name: what was typed, else the suggestion. */
export const itemNameOf = (state: DesignState, kind: DesignerKind): string =>
	(namesItself(kind) ? "" : state.itemName.trim()) ||
	suggestedName(state, kind);

/** The name on the item's card: a Name Tag and a title show only their text. */
export function cardNameOf(state: DesignState, kind: DesignerKind): string {
	if (kind.needs === "tag") {
		return state.tagText;
	}
	return kind.needs === "title"
		? designText(state, kind)
		: itemNameOf(state, kind);
}

/** What is wrong with a title's colours, in plain words, or null. */
export function titleColorProblem(
	state: DesignState,
	kind: DesignerKind
): string | null {
	const gradient = kindGradient(state, kind);
	const look = titleLook(
		kind,
		gradient ? { gradient } : { color: kindColor(state, kind) }
	);
	if (look.problem === null) {
		return null;
	}
	if (look.problem === "missing") {
		return "Pick a colour first.";
	}
	return gradient
		? "Pick brighter colours: one of these is too dark to read in the game."
		: "Pick a brighter colour: this one is too dark to read in the game.";
}

/**
 * What is still wrong with the design, in plain words, or null when it can
 * be submitted. `hasSound`: a sound file is loaded (sound kinds).
 */
export function designProblem(
	state: DesignState,
	kind: DesignerKind,
	hasSound: boolean
): string | null {
	const text = designText(state, kind);
	if (kind.needs === "tag") {
		const problem = tagProblem(text);
		return problem ? TAG_PROBLEM_TEXT[problem] : null;
	}
	if (kind.needs === "title") {
		const problem = titleProblem(kind, text);
		return problem
			? titleProblemText(kind, problem)
			: titleColorProblem(state, kind);
	}
	if (kind.needs === "text") {
		const problem = textProblem(kind, text);
		if (problem) {
			return textProblemText(kind, problem, text);
		}
		if (!textKindColor(kindColor(state, kind))) {
			return "Pick a brighter colour: this one is too dark to read in game chat.";
		}
	}
	if (kind.needs === "sound" && !hasSound) {
		return "Choose a sound file first.";
	}
	return itemNameOf(state, kind) ? null : "Give the item a name.";
}

/** The store item's `function` (sounds: once uploaded). */
export const functionPreview = (
	state: DesignState,
	kind: DesignerKind
): string =>
	designFunction(kind, {
		color: kindColor(state, kind),
		dyeBlu: state.dyeBlu,
		dyeRed: state.dyeRed,
		gradient: kindGradient(state, kind),
		look: state.look,
		text: designText(state, kind),
	});

/** A gradient, or one colour when there is none, for the submission body. */
function paintInput(
	state: DesignState,
	kind: DesignerKind
): Pick<DesignInput, "color" | "gradient"> {
	const gradient = kindGradient(state, kind);
	return gradient ? { gradient } : { color: kindColor(state, kind) };
}

/** `designer` of the submission body. */
export function designInput(
	state: DesignState,
	uploadId: string | null
): DesignInput {
	const kind = designerKind(state.kindId);
	const input: DesignInput = { kind: kind.id };
	if (kind.needs === "tag") {
		input.color = state.color;
		input.tagText = designText(state, kind);
		input.tagAfterName = state.afterName;
	} else if (kind.needs === "text") {
		input.color = kindColor(state, kind);
		input.tagText = designText(state, kind);
	} else if (kind.needs === "title") {
		Object.assign(input, paintInput(state, kind));
		input.tagText = designText(state, kind);
	} else if (kind.needs === "paint") {
		Object.assign(input, paintInput(state, kind));
	} else if (kind.needs === "ragdoll") {
		input.look = state.look;
	} else if (kind.needs === "color") {
		input.color = state.color;
	} else if (kind.needs === "team-colors") {
		input.dyeRed = state.dyeRed;
		input.dyeBlu = state.dyeBlu;
	} else if (uploadId) {
		input.uploadId = uploadId;
	}
	return input;
}
