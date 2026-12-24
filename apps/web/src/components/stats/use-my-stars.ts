"use client";

import type { MyMissionStars } from "@hype/contracts/mission-stars";
import type { MissionBestStars } from "@hype/contracts/mission-times";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";

/** The viewer's most stars by mission; `null` when signed out or not read yet. */
export function useMyStars(): ReadonlyMap<string, MissionBestStars> | null {
	const me = useMe();
	const { data } = useQuery({
		enabled: Boolean(me.data),
		queryFn: () =>
			api.get<MyMissionStars>("/api/stats/leaderboards/missions/mine"),
		queryKey: ["stats", "leaderboards", "missions", "mine"],
		staleTime: 60_000,
	});
	return useMemo(
		() =>
			data ? new Map(data.items.map(({ id, stars }) => [id, stars])) : null,
		[data]
	);
}
