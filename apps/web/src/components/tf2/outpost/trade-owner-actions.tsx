"use client";

// What a trader does with their own trade: bump it back to the top (once
// per cooldown) and close it, saying where it sold if they like.

import { BUMP_COOLDOWN_MS, type Listing } from "@hype/contracts/tf2-trading";
import type { CloseAnswer } from "@hype/contracts/trade-close";
import { Button } from "@hype/ui/components/button";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { SoldDialog } from "@/components/market/posts/sold-dialog";
import { bumpTrade, closeTrade } from "@/lib/tf2/trading";
import { toast } from "@/lib/toast";

import { tradeError } from "./trade-errors";
import { refreshTrades } from "./use-trades";

/** True once the cooldown since the last bump has passed. */
function useBumpReady(bumpedAt: string): boolean {
	const readyAt = new Date(bumpedAt).getTime() + BUMP_COOLDOWN_MS;
	const [ready, setReady] = useState(false);
	useEffect(() => {
		const wait = readyAt - Date.now();
		setReady(wait <= 0);
		if (wait <= 0) {
			return;
		}
		const timer = window.setTimeout(() => setReady(true), wait);
		return () => window.clearTimeout(timer);
	}, [readyAt]);
	return ready;
}

export function TradeOwnerActions({ listing }: { listing: Listing }) {
	const client = useQueryClient();
	const [closing, setClosing] = useState(false);
	const ready = useBumpReady(listing.bumpedAt);
	const bump = useMutation({
		mutationFn: () => bumpTrade(listing.id),
		onError: (error) => toast.error(tradeError(error, "Couldn't bump it.")),
		onSuccess: () => {
			toast.success("Bumped to the top.");
			return refreshTrades(client);
		},
	});
	const close = useMutation({
		mutationFn: (answer: CloseAnswer) => closeTrade(listing.id, answer),
		onError: (error) => toast.error(tradeError(error, "Couldn't close it.")),
		onSuccess: () => {
			toast.success("Trade closed.");
			return refreshTrades(client);
		},
	});
	if (listing.status === "closed") {
		return null;
	}
	return (
		<>
			{listing.hidden ? null : (
				<Button
					busy={bump.isPending}
					disabled={!ready}
					onClick={() => bump.mutate()}
					size="sm"
					title={ready ? undefined : "A trade can be bumped every 30 minutes"}
				>
					Bump
				</Button>
			)}
			<Button
				busy={close.isPending}
				onClick={() => setClosing(true)}
				size="sm"
				variant="secondary"
			>
				Close
			</Button>
			<SoldDialog
				onAnswer={(answer) => close.mutate(answer)}
				onOpenChange={setClosing}
				open={closing}
				title="Close this trade?"
			/>
		</>
	);
}
