// Apart from hunt-words.ts: the menu is on every page and needs only this.
import type { HuntView } from "@hype/contracts/hunt";

/** How long the menu still leads to a hunt that is over. */
export const WON_IN_MENU_MS = 14 * 24 * 60 * 60_000;

/** Does the main menu lead to `hunt`? While it runs, and for two weeks after. */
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
