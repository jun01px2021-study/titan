// What the staff board's readers (#497) hand to ./board.ts: a card before it
// is known who looks at it.
import {
	BOARD_DONE_DAYS,
	type BoardCard,
	type BoardSource,
} from "@hype/contracts/staff-board";

/** A card with every move its record allows, before the viewer's role counts. */
export type BoardItem = BoardCard;

export interface BoardPart {
	/** Sources with more records than the board reads. */
	cut: BoardSource[];
	items: BoardItem[];
}

/** Newest open records read per kind. The board is no archive. */
export const MAX_OPEN = 1000;
/** Newest finished records read per kind. */
export const MAX_DONE = 200;

/** Finished before this: not on the board any more. */
export const doneSince = (now = new Date()): Date =>
	new Date(now.getTime() - BOARD_DONE_DAYS * 86_400_000);
