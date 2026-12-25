"use client";

// Apart from use-hunt.ts: the menu is on every page and needs only this much.
import type { HuntAnswer } from "@hype/contracts/hunt";
import { useQuery } from "@tanstack/react-query";

import { api } from "@/lib/api-client";

import { showInMenu } from "./hunt-in-menu";

/** Every read of the hunt is under this key, the player's own cards too. */
export const HUNT_KEY = ["hunt"] as const;
export const HUNT_STATE_KEY = [...HUNT_KEY, "state"] as const;
/** The menu only wants to know if there is a hunt. */
const MENU_STALE_MS = 5 * 60_000;

export const readHunt = () => api.get<HuntAnswer>("/api/hunt");

/** Does the menu lead to The Hunt? Asked once in a while, no when that fails. */
export function useHuntInMenu(enabled: boolean): boolean {
	const { data } = useQuery({
		enabled,
		queryFn: readHunt,
		queryKey: HUNT_STATE_KEY,
		retry: false,
		staleTime: MENU_STALE_MS,
	});
	return enabled && showInMenu(data?.hunt, Date.now());
}
