"use client";

import type { StaffServerChoices } from "@hype/contracts/admin";
import { useQuery } from "@tanstack/react-query";

import { api } from "@/lib/api-client";

import { SERVER_CHOICES_KEY } from "./server-scope";

/** The servers and modes a ban or a grant can be limited to (mod+). */
export function useServerChoices(enabled = true) {
	return useQuery({
		enabled,
		queryFn: () => api.get<StaffServerChoices>("/api/admin/staff/servers"),
		queryKey: SERVER_CHOICES_KEY,
		staleTime: 60_000,
	});
}
