"use client";

// Gift Wrap (#1351) in the inspect view of one of your items: wrap a
// tradable item into a present with a Gift Wrap from the shop. The window then
// shows the present (./present-body.tsx). The server decides what may be
// wrapped (apps/server/src/services/inventory/gift-wrap.ts).
import {
	GIFT_WRAP_FUNCTION,
	type GiftWrapState,
} from "@hype/contracts/gift-wrap";
import { useQuery } from "@tanstack/react-query";
import { GiftIcon } from "lucide-react";
import { HoldButton } from "@/components/core/micro/hold-button";
import { api } from "@/lib/api-client";
import { INVENTORY_KEY } from "./hooks";
import type { InventoryRow } from "./types";
import type { PresentControls } from "./use-present";

/** Wrap an item you own, or how to use a Gift Wrap. */
export function GiftWrapPanel({
	item,
	present,
}: {
	item: InventoryRow;
	present: PresentControls;
}) {
	if (item.function === GIFT_WRAP_FUNCTION) {
		return (
			<p className="text-muted-foreground text-sm">
				To use it, open a tradable item in your inventory and choose Wrap as a
				present.
			</p>
		);
	}
	return <WrapAction id={item.id} present={present} />;
}

function WrapAction({ id, present }: { id: string; present: PresentControls }) {
	const state = useQuery({
		queryFn: () => api.get<GiftWrapState>(`/api/inventory/items/${id}/wrap`),
		queryKey: [...INVENTORY_KEY, "item", id, "wrap"],
	});
	const { data } = state;
	// Without a Gift Wrap there is nothing to do here (the shop sells them).
	if (!data || data.wraps === 0) {
		return null;
	}
	if (data.blocked) {
		return (
			<p className="flex items-center gap-1.5 text-muted-foreground text-xs">
				<GiftIcon className="size-3.5" />
				Gift Wrap: {data.blocked}
			</p>
		);
	}
	return (
		<div className="flex flex-wrap items-center gap-2">
			<HoldButton
				disabled={present.wrapping}
				onConfirm={present.wrap}
				size="sm"
				variant="outline"
			>
				<GiftIcon />
				Hold to wrap as a present
			</HoldButton>
			<span className="text-muted-foreground text-xs">
				Uses 1 of your {data.wraps} Gift Wrap{data.wraps === 1 ? "" : "s"}. It
				stays in your inventory as a present until you send it.
				{data.takesOff ? " You are wearing it, so it is taken off." : null}
			</span>
		</div>
	);
}
