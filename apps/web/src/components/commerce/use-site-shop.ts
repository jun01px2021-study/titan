"use client";

import type { WardrobeResponse } from "@hype/contracts/wardrobe";
import { useQuery } from "@tanstack/react-query";

import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";

/** The query of what a player owns and wears: one cache for all who ask. */
export const WARDROBE_KEY = ["wardrobe"] as const;

const NONE: ReadonlySet<string> = new Set();

/** The signed-in viewer's Wardrobe (GET /api/wardrobe). */
export function useMyWardrobe() {
	const { data: me } = useMe();
	return useQuery({
		enabled: Boolean(me),
		queryFn: () => api.get<WardrobeResponse>("/api/wardrobe"),
		queryKey: [...WARDROBE_KEY, me?.user.id ?? null],
		staleTime: 30_000,
	});
}

/** The Wardrobe items the signed-in viewer owns. */
export function useWardrobeOwned(): ReadonlySet<string> {
	const wardrobe = useMyWardrobe();
	return wardrobe.data?.owned ? new Set(wardrobe.data.owned) : NONE;
}
