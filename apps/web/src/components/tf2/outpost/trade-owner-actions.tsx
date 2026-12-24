"use client";

// What a trader does with their own trade: bump it back to the top (once
// per cooldown), have it bumped by itself with Titan+, and close it, saying
// where it sold if they like.

import { BUMP_COOLDOWN_MS, type Listing } from "@hype/contracts/tf2-trading";
import type { CloseAnswer } from "@hype/contracts/trade-close";
import { Button } from "@hype/ui/components/button";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import {
	AutoBumpSwitch,
	useMinutesUntil,
} from "@/components/market/posts/auto-bump";
import { SoldDialog } from "@/components/market/posts/sold-dialog";
import { bumpTrade, closeTrade, setAutoBump } from "@/lib/tf2/trading";
import { toast } from "@/lib/toast";

import { tradeError } from "./trade-errors";
import { refreshTrades, useTradeUsage } from "./use-trades";

/** When the cooldown since the last bump has passed. */
const nextBumpAt = ({ bumpedAt }: Listing) =>
	new Date(Date.parse(bumpedAt) + BUMP_COOLDOWN_MS).toISOString();

function OpenTradeAutoBump({ listing }: { listing: Listing }) {
	const client = useQueryClient();
	const usage = useTradeUsage();
	const save = useMutation({
		mutationFn: (on: boolean) => setAutoBump(listing.id, on),
		onError: (error) =>
			toast.error(tradeError(error, "Couldn't change auto-bump.")),
		onSuccess: (_, on) => {
			toast.success(on ? "Auto-bump is on." : "Auto-bump is off.");
			return refreshTrades(client);
		},
	});
	return (
		<AutoBumpSwitch
			busy={save.isPending}
			nextBumpAt={nextBumpAt(listing)}
			onChange={(on) => save.mutate(on)}
			plus={usage.data?.plus}
			state={listing.autoBump}
		/>
	);
}

/** The Titan+ auto-bump switch of your own trade; nothing on a closed or hidden one. */
export function TradeAutoBump({ listing }: { listing: Listing }) {
	return listing.status === "closed" || listing.hidden ? null : (
		<OpenTradeAutoBump listing={listing} />
	);
}

export function TradeOwnerActions({ listing }: { listing: Listing }) {
	const client = useQueryClient();
	const [closing, setClosing] = useState(false);
	const wait = useMinutesUntil(nextBumpAt(listing));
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
					disabled={wait !== 0}
					onClick={() => bump.mutate()}
					size="sm"
				>
					{wait ? `Bump again in ${wait} min` : "Bump"}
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
