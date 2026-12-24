"use client";

import type { EventFee } from "@hype/contracts/event-fee";
import { useQuery } from "@tanstack/react-query";

import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";

export const EVENT_FEE_KEY = ["events", "fee"] as const;

/** What the viewer pays to create an event. Not `paid`: nothing (staff, edits). */
export function useEventFee({
	editing,
	staff,
}: {
	editing: boolean;
	staff: boolean;
}) {
	const paid = !(editing || staff);
	const { data: me } = useMe();
	const query = useQuery({
		enabled: paid,
		queryFn: () => api.get<EventFee>("/api/events/fee"),
		queryKey: EVENT_FEE_KEY,
	});
	const balance = me?.balances.gems ?? 0;
	const price = paid ? query.data?.gems : 0;
	return {
		balance,
		/** The price is known and the viewer has it. */
		canPay: price !== undefined && price <= balance,
		paid,
		price,
		query,
	};
}
