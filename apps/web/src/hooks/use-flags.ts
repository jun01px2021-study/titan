"use client";

import type { FeatureSwitches } from "@hype/contracts/feature-switches";
import {
	defaultFeatureFlags,
	type FeatureFlags,
} from "@hype/contracts/flag-registry";
import { useQuery } from "@tanstack/react-query";
import { useIsMinor } from "@/components/age/use-minor";
import { useHydrated } from "@/hooks/use-hydrated";
import { api } from "@/lib/api-client";
import { useFeatureSwitches } from "./use-feature-switches";

export const FLAGS_QUERY_KEY = ["core", "flags"] as const;

/**
 * The registry defaults overlaid with what the API answered: a flag the API
 * does not know yet (older server) keeps its default.
 */
export function withFlagDefaults(
	data: Partial<FeatureFlags> | null | undefined
): FeatureFlags {
	const flags = defaultFeatureFlags();
	for (const key of Object.keys(flags) as (keyof FeatureFlags)[]) {
		const value = data?.[key];
		if (typeof value === "boolean") {
			flags[key] = value;
		}
	}
	return flags;
}

/**
 * What the nav decides an entry's visibility on: flags, env switches and
 * whether the viewer said they are under 18 (`adultOnly` entries, the arcade).
 */
export type SiteFlags = FeatureFlags & FeatureSwitches & { minor: boolean };

/**
 * Feature flags (`GET /api/core/flags`, public and cached 30 s) and the
 * API's env switches (useFeatureSwitches). Until the first answer, and when
 * it fails, every flag has its registry default and every switch is off. The
 * same until the caller has hydrated: a streamed part of the page hydrates
 * after the sidebar has the answer, which the server did not draw (#1424).
 * `minor` is true for a player who said they are under 18 (useIsMinor): the
 * casino, crates and arcade are hidden for them.
 */
export function useFlags(): SiteFlags {
	const switches = useFeatureSwitches();
	const minor = useIsMinor();
	const hydrated = useHydrated();
	const { data } = useQuery({
		queryFn: () => api.get<Partial<FeatureFlags>>("/api/core/flags"),
		queryKey: FLAGS_QUERY_KEY,
		staleTime: 30_000,
	});
	return {
		...withFlagDefaults(hydrated ? data : undefined),
		...switches,
		minor,
	};
}
