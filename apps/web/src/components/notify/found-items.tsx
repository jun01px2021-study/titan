"use client";

/**
 * Opens the item-found window for items that reached the player while they
 * were away, on any page: on page load, and again when a new notification
 * arrives while the site is open (a gift, a reward, a casino win). What the
 * player sees here is marked seen, so the game does not announce it again on
 * join (and what the game announced first never shows here).
 *   GET  /api/inventory/found          -> { items: FoundItem[] } (unseen, oldest first, max 50)
 *   POST /api/inventory/found/seen     { ids: string[] } -> { ids, seen }
 */
import type { FoundList, FoundSeenResponse } from "@hype/contracts/found";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";

import { useWishes } from "@/components/inventory/item-now";
import { api } from "@/lib/api-client";
import { useWindowsHeld } from "@/lib/hold-windows";

const ItemFoundDialog = dynamic(
	() => import("./item-found-dialog").then((m) => m.ItemFoundDialog),
	{ ssr: false }
);

const FOUND_KEY = ["inventory", "found"] as const;

export function FoundItemsWatcher({ unread }: { unread: number }) {
	const queryClient = useQueryClient();
	const found = useQuery({
		queryFn: () => api.get<FoundList>("/api/inventory/found"),
		queryKey: FOUND_KEY,
		// Once per page load, then on new notifications (below).
		refetchOnWindowFocus: false,
		staleTime: Number.POSITIVE_INFINITY,
	});
	// A new notification while on the site may carry a new item.
	const lastUnread = useRef(unread);
	useEffect(() => {
		const before = lastUnread.current;
		lastUnread.current = unread;
		if (unread > before) {
			queryClient.invalidateQueries({ queryKey: FOUND_KEY });
		}
	}, [unread, queryClient]);
	const seen = useMutation({
		mutationFn: (ids: string[]) =>
			api.post<FoundSeenResponse>("/api/inventory/found/seen", { ids }),
		// The backpack may show "new" marks; the window itself stays closed
		// until the next page load, even if the player skipped some items.
		onSettled: () => {
			queryClient.invalidateQueries({
				predicate: (q) =>
					q.queryKey[0] === "inventory" && q.queryKey[1] !== "found",
			});
		},
	});

	const held = useWindowsHeld();
	// An item of the window is being opened or used (#2030): the rest follows.
	const { busy, wish } = useWishes();
	const [round, setRound] = useState(0);
	const items = found.data?.items ?? [];
	if (held || busy !== null || wish !== null || items.length === 0) {
		return null;
	}
	return (
		<ItemFoundDialog
			items={items}
			// One window per batch; a new batch remounts it at the first item.
			key={`${round}-${items[0]?.id}`}
			onSeen={(ids, more) => {
				const left = more ? items.filter(({ id }) => !ids.includes(id)) : [];
				queryClient.setQueryData<FoundList>(FOUND_KEY, { items: left });
				setRound(round + 1);
				if (ids.length > 0) {
					seen.mutate(ids);
				}
			}}
		/>
	);
}
