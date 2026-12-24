// The words and the clock of The Hunt (#387), without any React.
import type { HuntCardView, HuntNow, HuntView } from "@hype/contracts/hunt";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** How long the menu still leads to a hunt somebody won. */
export const WON_IN_MENU_MS = 14 * DAY;

/** "2d 3h", "1h 20m" or "5:09" until `at`; null without a time or once it is past. */
export function countdown(at: string | null, now: number): string | null {
	const left = at ? Date.parse(at) - now : Number.NaN;
	if (!(left > 0)) {
		return null;
	}
	if (left >= DAY) {
		return `${Math.floor(left / DAY)}d ${Math.floor((left % DAY) / HOUR)}h`;
	}
	if (left >= HOUR) {
		return `${Math.floor(left / HOUR)}h ${Math.floor((left % HOUR) / MINUTE)}m`;
	}
	const seconds = Math.ceil(left / SECOND);
	return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** Does the main menu lead to `hunt`? While it runs, and two weeks after a win. */
export function showInMenu(
	hunt: Pick<HuntView, "endedAt" | "state"> | null | undefined,
	now: number
): boolean {
	if (!hunt) {
		return false;
	}
	if (hunt.state === "running") {
		return true;
	}
	return (
		hunt.endedAt !== null && now < Date.parse(hunt.endedAt) + WON_IN_MENU_MS
	);
}

export type CardState = "found" | "hidden" | "out";

/** Found by somebody, out on a server right now, or still to come. */
export function cardState(card: HuntCardView, now: HuntNow): CardState {
	if (card.foundAt) {
		return "found";
	}
	return now.phase === "hidden" && now.card === card.card ? "out" : "hidden";
}

/** The name of card `number` of the hunt. */
export const cardName = (hunt: HuntView, number: number | null): string =>
	hunt.cards.find((card) => card.card === number)?.name ?? "next card";

/** The heading over what goes on now. */
export function nowTitle(hunt: HuntView): string {
	const { card, phase } = hunt.now;
	if (phase === "hidden") {
		return `The ${cardName(hunt, card)} is out now`;
	}
	if (phase === "waiting") {
		return hunt.found === 0
			? "The first card is coming"
			: "The next card is coming";
	}
	return phase === "race" ? "All nine are found" : "The hunt is over";
}

/** "You have 3 of 9 cards". */
export const heldLine = (held: number, total: number): string =>
	held === total
		? `You have all ${total} cards`
		: `You have ${held} of ${total} cards`;
