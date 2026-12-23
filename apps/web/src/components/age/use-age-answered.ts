"use client";

import type { AgeStatus } from "@hype/contracts/age";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";

import { ME_QUERY_KEY } from "@/lib/live/query-keys";
import type { Me } from "@/lib/types";

/** After an answer to the 18+ question: the page and the menus follow it at once. */
export function useAgeAnswered() {
	const queryClient = useQueryClient();
	const router = useRouter();
	return (age: AgeStatus) => {
		queryClient.setQueryData<Me | null>(ME_QUERY_KEY, (m) =>
			m ? { ...m, age } : m
		);
		router.refresh();
	};
}
