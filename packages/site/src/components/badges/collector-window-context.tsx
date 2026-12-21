"use client";

import type { CollectorKind } from "@hype/contracts/collector-levels";
import { createContext, useContext } from "react";

// The collector window (#1212): a profile's item and card collector stats
// open every collector badge and rank for that player. The profile page
// provides the opener (apps/web collector-window-host.tsx, which keeps the
// open track in the address); a level chip or a featured stat tile inside it
// becomes a button only for that profile's player, so a chip anywhere else
// (the account menu, a hover card) stays a plain chip, never a dead button.

export interface CollectorWindowOpener {
	open: (kind: CollectorKind) => void;
	/** Whose profile provides it: only their stats open it. */
	steamId: string;
}

export const CollectorWindowContext =
	createContext<CollectorWindowOpener | null>(null);

/** The featured stat keys (#963) that are collector levels. */
export const COLLECTOR_STAT_KINDS: Readonly<Record<string, CollectorKind>> = {
	cardCollector: "cards",
	itemCollector: "items",
};

const WORDS: Record<CollectorKind, string> = {
	cards: "card collector",
	items: "item collector",
};

/** The opener for `steamId`'s stats, or null where none is provided. */
export function useCollectorOpener(
	steamId: string | null | undefined
): ((kind: CollectorKind) => void) | null {
	const opener = useContext(CollectorWindowContext);
	return opener && steamId && opener.steamId === steamId ? opener.open : null;
}

/**
 * A button over the whole stat (its box must be `relative`), so the stat
 * keeps its own markup (a chip, a term and its value) and the press opens
 * the collector window on its track.
 */
export function CollectorOpenButton({
	kind,
	open,
}: {
	kind: CollectorKind;
	open: (kind: CollectorKind) => void;
}) {
	return (
		<button
			aria-haspopup="dialog"
			className="absolute inset-0 cursor-pointer rounded-[inherit] outline-none transition-colors hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-ring"
			data-collector={kind}
			onClick={() => open(kind)}
			type="button"
		>
			<span className="sr-only">{`Show every ${WORDS[kind]} badge`}</span>
		</button>
	);
}
