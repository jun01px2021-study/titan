// What the hunt form holds while staff type (#387), and how it becomes the
// body the API takes.
import {
	HUNT_GAP_DEFAULT,
	HUNT_LIMITS,
	type HuntItem,
	type StaffHunt,
} from "@hype/contracts/hunt";

export interface HuntDraft {
	/** Minutes between a find and the next card, as typed. */
	gap: string;
	name: string;
	/** Item id; empty while there is no prize. */
	prizeItemId: string;
}

/** The body of a new hunt and of a change. */
export interface HuntDraftInput {
	gapMinutes: number;
	name: string;
	prizeItemId: string | null;
}

const WHOLE_NUMBER = /^\d+$/;

export const huntDraftOf = (hunt?: StaffHunt): HuntDraft => ({
	gap: String(hunt?.gapMinutes ?? HUNT_GAP_DEFAULT),
	name: hunt?.name ?? "",
	prizeItemId: hunt?.prize?.itemId ?? "",
});

export function huntDraftErrors(draft: HuntDraft): {
	gap?: string;
	name?: string;
} {
	const { gapMinutes, name } = HUNT_LIMITS;
	const letters = draft.name.trim().length;
	const minutes = WHOLE_NUMBER.test(draft.gap.trim())
		? Number(draft.gap)
		: Number.NaN;
	return {
		gap:
			minutes >= gapMinutes.min && minutes <= gapMinutes.max
				? undefined
				: `Use a whole number from ${gapMinutes.min} to ${gapMinutes.max}.`,
		name:
			letters >= name.min && letters <= name.max
				? undefined
				: `Use ${name.min} to ${name.max} characters.`,
	};
}

export const huntInputOf = (draft: HuntDraft): HuntDraftInput => ({
	gapMinutes: Number(draft.gap),
	name: draft.name.trim(),
	prizeItemId: draft.prizeItemId || null,
});

/** The free prizes, with the one this hunt already has in front. */
export const prizeChoices = (
	prizes: readonly HuntItem[],
	own: HuntItem | null | undefined
): HuntItem[] =>
	own && !prizes.some(({ itemId }) => itemId === own.itemId)
		? [own, ...prizes]
		: [...prizes];
