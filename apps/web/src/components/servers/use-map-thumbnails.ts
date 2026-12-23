"use client";

import type { MapCovers } from "@hype/contracts/maps";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { api } from "@/lib/api-client";

/**
 * Every map's picture from the maps database (`GET /api/maps/covers`), by
 * lower-case name: the first choice wherever a map is shown (read it with
 * map-pictures.ts `mapCover`). Until it loads, or if it fails, the stock
 * pictures stand in.
 */
export function useMapThumbnails(): ReadonlyMap<string, string> {
	const { data } = useQuery({
		queryFn: () => api.get<MapCovers>("/api/maps/covers"),
		queryKey: ["maps", "covers"],
		staleTime: 5 * 60_000,
	});
	return useMemo(() => new Map(Object.entries(data?.covers ?? {})), [data]);
}
