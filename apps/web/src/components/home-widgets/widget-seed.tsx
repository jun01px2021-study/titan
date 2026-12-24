"use client";

import type { AdventState } from "@hype/contracts/advent";
import type { LegendsHunt } from "@hype/contracts/legends-hunt";
import type { MapWeek } from "@hype/contracts/map-week";
import { createContext, type ReactNode, useContext } from "react";

import type { BrowserResponse } from "@/components/servers/types";
import type { HomePanel } from "@/components/social/types";

/**
 * What the page already read on the server for the first HTML (the timeline,
 * components/social/timeline.tsx): the widgets that show it start from it
 * instead of a loading bar, then refresh on their own.
 */
export interface WidgetSeed {
	/** GET /api/advent: the advent calendar, or null when none runs. */
	advent: AdventState | null;
	/** The open legend hunt (lib/legends-hunt.ts), or null. */
	hunt: LegendsHunt | null;
	/** The map of the week (lib/map-week.ts), or null. */
	mapWeek: MapWeek | null;
	/** The request's clock, for the hunt strip's "wakes in". */
	nowMs: number;
	/** GET /api/social/home: news. */
	panel: HomePanel | null;
	/** GET /api/servers. */
	servers: BrowserResponse | null;
}

const EMPTY: WidgetSeed = {
	advent: null,
	hunt: null,
	mapWeek: null,
	nowMs: 0,
	panel: null,
	servers: null,
};

const Ctx = createContext<WidgetSeed>(EMPTY);

export function WidgetSeedProvider({
	children,
	seed,
}: {
	children: ReactNode;
	seed: WidgetSeed;
}) {
	return <Ctx value={seed}>{children}</Ctx>;
}

export const useWidgetSeed = (): WidgetSeed => useContext(Ctx);
