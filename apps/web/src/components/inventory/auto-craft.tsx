"use client";

import {
	CRAFT_BATCH_MAX,
	type CraftBatchResult,
} from "@hype/contracts/inventory";
import { Button } from "@hype/ui/components/button";
import { useMutation } from "@tanstack/react-query";
import { LayersIcon } from "lucide-react";
import {
	BatchResultSheet,
	LastResultButton,
	useBatchResult,
} from "@/components/core/batch-result";
import { api } from "@/lib/api-client";
import { CraftBatchSummary } from "./craft-batch-result";
import { toastError, useInvalidateInventory } from "./hooks";
import type { CardSeries } from "./types";

/** Whole sets a series' cards make: the fewest copies of any one card. */
export const setsOf = (s: CardSeries) =>
	s.cards.length > 0 ? Math.min(...s.cards.map((c) => c.count)) : 0;

/**
 * Auto craft (#1223): one press crafts every set the player's cards make
 * (up to {@link CRAFT_BATCH_MAX}) in one server request.
 */
export function useAutoCraft() {
	const invalidate = useInvalidateInventory();
	const state = useBatchResult<CraftBatchResult>();
	const mutation = useMutation({
		mutationFn: (seriesId: number) =>
			api.post<CraftBatchResult>("/api/inventory/cards/craft-batch", {
				series: seriesId,
			}),
		onError: toastError,
		onMutate: () => state.clear(),
		onSuccess: async (res) => {
			state.show(res);
			await invalidate();
		},
	});
	return { mutation, state };
}

export type AutoCraft = ReturnType<typeof useAutoCraft>;

/** "Auto craft ×3" next to Craft, plus "Last result" once it has run. */
export function AutoCraftButton({
	auto,
	disabled,
	series,
}: {
	auto: AutoCraft;
	disabled: boolean;
	series: CardSeries;
}) {
	const pending =
		auto.mutation.isPending && auto.mutation.variables === series.id;
	const sets = Math.min(setsOf(series), CRAFT_BATCH_MAX);
	let label = "Auto craft";
	if (pending) {
		label = "Crafting…";
	} else if (sets > 1) {
		label = `Auto craft ×${sets}`;
	}
	return (
		<>
			<Button
				disabled={!series.craftable || disabled || auto.mutation.isPending}
				onClick={() => auto.mutation.mutate(series.id)}
				title={`Craft every set your cards make, up to ${CRAFT_BATCH_MAX} at once`}
				variant="outline"
			>
				<LayersIcon />
				{label}
			</Button>
			{auto.state.result?.seriesId === series.id ? (
				<LastResultButton state={auto.state} />
			) : null}
		</>
	);
}

/** The last Auto craft's result, under the set it crafted. */
export function AutoCraftResult({
	auto,
	series,
}: {
	auto: AutoCraft;
	series: CardSeries;
}) {
	if (auto.state.result?.seriesId !== series.id) {
		return null;
	}
	return (
		<BatchResultSheet state={auto.state} title="Auto craft">
			{(result) => <CraftBatchSummary result={result} />}
		</BatchResultSheet>
	);
}
