"use client";

import type { MileageSummary } from "@hype/contracts/mileage-api";
import { useQuery } from "@tanstack/react-query";

import { api } from "@/lib/api-client";

/** All of the player's Mileage: a claim refreshes the page and the wallet. */
export const MILEAGE_KEY = ["mileage"] as const;

/**
 * The player's own Mileage. Shared by the page and the wallet card, so it must
 * not import the catalogue of looks (@hype/contracts/mileage).
 */
export const useMileage = (enabled = true) =>
	useQuery({
		enabled,
		queryFn: () => api.get<MileageSummary>("/api/mileage"),
		queryKey: [...MILEAGE_KEY, "summary"],
		staleTime: 60_000,
	});

/** The cheapest look the player has not got and cannot pay yet. */
export const nextReward = ({ balance, rewards }: MileageSummary) =>
	rewards
		.filter((reward) => !reward.owned && reward.cost > balance)
		.sort((a, b) => a.cost - b.cost)[0];
