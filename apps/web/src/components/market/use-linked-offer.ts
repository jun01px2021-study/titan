"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

import { TRADING_PAGES } from "@/config/trading-pages";

const OFFER_HASH = /^#trade-([a-f0-9]{24})$/u;
const OFFER_ID = /^[a-f0-9]{24}$/u;

/** The offer that the address names, or null. */
function linkedOfferId(): string | null {
	const [, linked] = OFFER_HASH.exec(window.location.hash) ?? [];
	if (linked) {
		return linked;
	}
	const asked = new URLSearchParams(window.location.search).get("offer");
	return asked && OFFER_ID.test(asked) ? asked : null;
}

/**
 * Brings the offer of the address into view once the list is there (#2030):
 * `#trade-<id>` from its notification, `?offer=<id>` from `!offers` in game,
 * whose links cannot carry a hash (#1935). With `answered`, an offer that is not
 * in the list was answered meanwhile: the address moves on to the history.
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
		const id = linkedOfferId();
		if (!id) {
			return;
		}
		const anchor = `trade-${id}`;
		if (ids.includes(id)) {
			document.getElementById(anchor)?.scrollIntoView({ block: "center" });
		} else if (answered) {
			router.replace(`${TRADING_PAGES.history.path}#${anchor}` as Route);
		}
	}, [answered, ids, loaded, router]);
}
