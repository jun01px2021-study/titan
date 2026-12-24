// What the submission form asks for, per item type (#1344). The decisions are
// in @hype/contracts/workshop-item-types; the server checks the same ones.
import {
	type FormDecision,
	workshopDecisionOf,
} from "@hype/contracts/workshop-item-types";

/** The files and help of a type sent with this form, else null. */
export function formDecisionOf(itemType: string): FormDecision | null {
	const decision = workshopDecisionOf(itemType);
	return decision?.how === "form" ? decision : null;
}

/** The open types, and the item's own when it is an older one. */
export const itemTypeOptions = (
	open: readonly string[],
	current: string | undefined
): string[] =>
	current && !open.includes(current) ? [...open, current] : [...open];

/** A type of the Item Designer: a new one cannot be sent from the form. */
export const isMadeInDesigner = (itemType: string): boolean =>
	workshopDecisionOf(itemType)?.how === "designer";
