"use client";

import { useQuery } from "@tanstack/react-query";

import { api } from "@/lib/api-client";

import { INVENTORY_KEY } from "./hooks";
import type { InspectResult } from "./types";

/** Where the inspect view of one copy is cached. */
export const inspectKey = (id: string | null) =>
	[...INVENTORY_KEY, "item", id] as const;

/**
 * One inventory copy with all that can be done with it; none without an id.
 * Not `enabled`: only what is loaded already.
 */
export const useInspect = (id: string | null, enabled = true) =>
	useQuery({
		enabled: enabled && Boolean(id),
		queryFn: () => api.get<InspectResult>(`/api/inventory/items/${id}`),
		queryKey: inspectKey(id),
	});
