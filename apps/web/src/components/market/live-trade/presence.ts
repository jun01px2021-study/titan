// What the viewer is doing at the table, for the other player ("is typing",
// "is picking items", "is away"). An area of the page says what being busy in
// it means with `data-trade-presence`.
import type { LiveTradeBeatBody } from "@hype/contracts/live-trades";

export type OwnPresence = LiveTradeBeatBody["presence"];

/** This long after the last touch or key the player is only "here" again. */
export const BUSY_MS = 6000;

export interface LastBusy {
	at: number;
	doing: "picking" | "typing";
}

export function presenceOf(
	hidden: boolean,
	busy: LastBusy | null,
	now: number
): OwnPresence {
	if (hidden) {
		return "away";
	}
	return busy && now - busy.at < BUSY_MS ? busy.doing : "here";
}

/** The busy area `target` is in, if any. */
export function busyIn(target: EventTarget | null): LastBusy["doing"] | null {
	const area =
		target instanceof Element
			? target.closest<HTMLElement>("[data-trade-presence]")
			: null;
	const doing = area?.dataset.tradePresence;
	return doing === "picking" || doing === "typing" ? doing : null;
}
