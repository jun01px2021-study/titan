"use client";

import type { WardrobeResponse } from "@hype/contracts/wardrobe";
import { useQuery } from "@tanstack/react-query";

import { useFlags } from "@/hooks/use-flags";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";

/** The Cosmetics part's query (wardrobe-view.tsx): one cache for both. */
const WARDROBE_KEY = ["wardrobe"] as const;

const NONE: ReadonlySet<string> = new Set();

/**
 * The Wardrobe items the signed-in viewer owns, from the Cosmetics part's
 * query (GET /api/wardrobe), and whether the Wardrobe is on (its `wardrobe`
 * flag; its routes answer 404 while it is off).
 */
export function useWardrobeOwned(): {
	enabled: boolean;
	owned: ReadonlySet<string>;
} {
	const { data: me } = useMe();
	const flags = useFlags();
	const wardrobe = useQuery({
		enabled: Boolean(me) && flags.wardrobe,
		queryFn: () => api.get<WardrobeResponse>("/api/wardrobe"),
		queryKey: [...WARDROBE_KEY, me?.user.id ?? null],
		staleTime: 30_000,
	});
	return {
		enabled: flags.wardrobe,
		owned: wardrobe.data?.owned ? new Set(wardrobe.data.owned) : NONE,
	};
}
