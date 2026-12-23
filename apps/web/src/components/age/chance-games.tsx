import { isMinor } from "@hype/contracts/age";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { getMe } from "@/lib/session";

import { ArcadeAgeGate } from "./arcade-age-gate";

/**
 * Around the pages of every game of chance (the layout of its folder under
 * app/(site)/arcade): a 404 for a player who said they are under 18, and the
 * 18+ question first for a signed-in player without that answer. The API
 * enforces the same (apps/server lib/age-gate.ts). Titan Farm and The Climb
 * are no games of chance and stay outside it (#1753).
 */
export async function ChanceGames({ children }: { children: ReactNode }) {
	const me = await getMe();
	if (isMinor(me?.age?.bracket)) {
		notFound();
	}
	return <ArcadeAgeGate>{children}</ArcadeAgeGate>;
}
