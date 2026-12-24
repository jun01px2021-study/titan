/**
 * "Write it for me" of the Item Designer (#1176): a player's idea in, what the
 * open draft is filled with out. Nothing is stored. Zod free, for the page; the
 * route's schemas are in ./workshop-assist-schemas.
 */
import type { DeathRagdollLook } from "./death-ragdolls";
import type { DesignerKindId } from "./workshop-designer-kinds";

export const ASSIST_PATH = "/api/workshop/designer/assist";

/** Shortest and longest idea, in characters. */
export const ASSIST_PROMPT_MIN = 3;
export const ASSIST_PROMPT_MAX = 300;
/** Tries of one player per hour. */
export const ASSIST_PER_HOUR = 10;
/** Tries of the whole site per 24 hours: bounds what it can cost in a day. */
export const ASSIST_PER_DAY = 500;
/** Longest description it writes. */
export const ASSIST_DESCRIPTION_MAX = 500;
/** Longest item name: the limit of the designer's name field. */
export const ASSIST_NAME_MAX = 80;

export interface AssistRequest {
	kind: DesignerKindId;
	prompt: string;
}

/** Only the fields of the asked kind are there; what is left out stays as it is. */
export interface AssistFill {
	/** Name Tag: shown after the name. */
	afterName?: boolean;
	/** The colour of a tag, a text, a chat paint or a Building Title (6 hex digits). */
	color?: string;
	/** Plain sentences for the submission, "" when there are none. */
	description: string;
	dyeBlu?: string;
	dyeRed?: string;
	itemName?: string;
	look?: DeathRagdollLook;
	/** Title and Paint Can: "RRGGBB" or a gradient spec. */
	spec?: string;
	/** The words; a Name Tag's with its colour codes. */
	text?: string;
}

/** `enabled` is false while the server has no model set: then there is no button. */
export interface AssistStatus {
	enabled: boolean;
}
