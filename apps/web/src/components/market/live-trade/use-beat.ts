"use client";

import {
	LIVE_TRADE_BEAT_MS,
	type LiveTradeBeatAnswer,
} from "@hype/contracts/live-trades";
import { useEffect } from "react";
import { api } from "@/lib/api-client";
import { LIVE_TRADES_API } from "./paths";
import {
	busyIn,
	type LastBusy,
	type OwnPresence,
	presenceOf,
} from "./presence";

/**
 * Tells the server every few seconds that this page is still at the table and
 * what the viewer is doing, at once when that changes. When the page stops
 * (closed, no connection), the other player reads that the viewer is gone.
 * `onRev` gets the newest revision of the table with every answer; it has to
 * stay the same function between renders.
 */
export function useBeat(
	id: string,
	open: boolean,
	onRev: (rev: number) => void
) {
	useEffect(() => {
		if (!open) {
			return;
		}
		let stopped = false;
		let busy: LastBusy | null = null;
		let told: OwnPresence | null = null;
		const send = async () => {
			told = presenceOf(document.hidden, busy, Date.now());
			try {
				const { rev } = await api.post<LiveTradeBeatAnswer>(
					`${LIVE_TRADES_API}/${id}/beat`,
					{ presence: told }
				);
				if (!stopped) {
					onRev(rev);
				}
			} catch {
				// The next report is only seconds away.
			}
		};
		const sendWhenNew = () => {
			if (presenceOf(document.hidden, busy, Date.now()) !== told) {
				send();
			}
		};
		const onBusy = (event: Event) => {
			const doing = busyIn(event.target);
			if (doing) {
				busy = { at: Date.now(), doing };
				sendWhenNew();
			}
		};
		send();
		const timer = setInterval(send, LIVE_TRADE_BEAT_MS);
		document.addEventListener("visibilitychange", sendWhenNew);
		document.addEventListener("input", onBusy);
		document.addEventListener("pointerdown", onBusy);
		return () => {
			stopped = true;
			clearInterval(timer);
			document.removeEventListener("visibilitychange", sendWhenNew);
			document.removeEventListener("input", onBusy);
			document.removeEventListener("pointerdown", onBusy);
		};
	}, [id, open, onRev]);
}
