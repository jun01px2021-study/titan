"use client";

import { plainPlayerName } from "@hype/contracts/colour-codes";

import { useMe } from "@/hooks/use-me";

/**
 * The name an in-game preview is drawn on: the viewer's own, as the game
 * prints it (no colour codes), or "Your name" when signed out.
 */
export function useViewerName(): string {
	const { data: me } = useMe();
	return plainPlayerName(me?.user.name) || "Your name";
}
