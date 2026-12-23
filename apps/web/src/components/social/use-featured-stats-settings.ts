"use client";

import {
	FEATURED_STATS_PATH,
	type FeaturedStatsSettings,
} from "@hype/contracts/featured-stats";
import { useQuery } from "@tanstack/react-query";

import { api } from "@/lib/api-client";

import { featuredSettingsKey } from "./featured-stats-keys";

/** Your saved stats; apart from the picker, so Settings can load that later. */
export function useFeaturedStatsSettings(enabled = true) {
	return useQuery({
		enabled,
		queryFn: () => api.get<FeaturedStatsSettings>(FEATURED_STATS_PATH),
		queryKey: featuredSettingsKey,
		staleTime: 60_000,
	});
}
