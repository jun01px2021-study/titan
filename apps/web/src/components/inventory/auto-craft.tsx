"use client";

import type { CardsJobRequest } from "@hype/contracts/bulk-jobs";
import { Button } from "@hype/ui/components/button";
import { useMutation } from "@tanstack/react-query";
import { LayersIcon } from "lucide-react";
import { useBulkStart } from "@/components/bulk-jobs/use-bulk-jobs";
import { formatNumber } from "@/lib/format";
import { toastError } from "./hooks";
import type { CardSeries } from "./types";

/** Whole sets a series' cards make: the fewest copies of any one card. */
const setsOf = (s: CardSeries) =>
	s.cards.length > 0 ? Math.min(...s.cards.map((c) => c.count)) : 0;

/**
 * Auto craft (#1223): one press crafts every set the player's cards make. The
 * server does it as a bulk job (#1721), so the page can be left; the toast
 * shows how far it is and then the result.
 */
export function useAutoCraft() {
	const start = useBulkStart<CardsJobRequest>("/api/inventory/cards/jobs");
	return useMutation({
		mutationFn: (series: number) => start({ series }),
		onError: toastError,
	});
}

/** "Auto craft ×3" next to Craft. */
export function AutoCraftButton({
	auto,
	disabled,
	series,
}: {
	auto: ReturnType<typeof useAutoCraft>;
	disabled: boolean;
	series: CardSeries;
}) {
	const sets = setsOf(series);
	return (
		<Button
			busy={auto.isPending}
			disabled={!series.craftable || disabled}
			onClick={() => auto.mutate(series.id)}
			title="Craft every set your cards make"
			variant="outline"
		>
			<LayersIcon />
			{sets > 1 ? `Auto craft ×${formatNumber(sets)}` : "Auto craft"}
		</Button>
	);
}
