"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

import { TRADING_PAGES } from "@/config/trading-pages";

const OFFER_HASH = /^#(trade-([a-f0-9]{24}))$/u;

/**
 * Brings the offer of the address (`#trade-<id>`, from its notification) into
 * view once the list is there (#2030). With `answered`, an offer that is not in
 * the list was answered meanwhile: the address moves on to the history.
 */
export function useLinkedOffer(
	ids: readonly string[],
	{ answered, loaded }: { answered: boolean; loaded: boolean }
) {
	const router = useRouter();
	const done = useRef(false);
	useEffect(() => {
		if (!loaded || done.current) {
			return;
		}
		done.current = true;
		const [hash, anchor, id] = OFFER_HASH.exec(window.location.hash) ?? [];
		if (!(anchor && id)) {
			return;
		}
		if (ids.includes(id)) {
			document.getElementById(anchor)?.scrollIntoView({ block: "center" });
		} else if (answered) {
			router.replace(`${TRADING_PAGES.history.path}${hash}` as Route);
		}
	}, [answered, ids, loaded, router]);
}
