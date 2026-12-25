"use client";

import type { ActivationResult } from "@hype/contracts/challenges";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { LockIcon } from "lucide-react";

import { ConfirmButton } from "@/components/core/confirm-button";
import {
	CurrencyAmount,
	CurrencyText,
} from "@/components/core/currency-amount";
import { useInvalidateMe, useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import { useAttemptKeys } from "@/lib/attempt-keys";
import { formatNumber } from "@/lib/format";
import { CHALLENGES_HUB_KEY } from "@/lib/live/query-keys";
import { toast } from "@/lib/toast";

import type { HubSet } from "../types";
import { errorMessage } from "../utils";
import { freeWords } from "./campaign-model";

/** What the viewer has, against the price. */
function balanceWords(gems: number | undefined, price: number): string {
	if (gems === undefined) {
		return "Sign in to unlock it.";
	}
	return gems < price
		? `You have ${formatNumber(gems)} gems, ${formatNumber(price - gems)} short.`
		: `You have ${formatNumber(gems)} gems.`;
}

/**
 * A campaign to unlock with gems (#190, #751): the price, the day it gets
 * free for everyone, and the button that pays and starts it. The server takes
 * the price shown here or none.
 */
export function UnlockBar({
	nowMs,
	price,
	set,
}: {
	nowMs: number;
	price: number;
	set: HubSet;
}) {
	const { data: me } = useMe();
	const queryClient = useQueryClient();
	const invalidateMe = useInvalidateMe();
	const attempts = useAttemptKeys();
	const scope = `unlock:${set.id}`;
	const refresh = () => {
		queryClient.invalidateQueries({ queryKey: CHALLENGES_HUB_KEY });
		invalidateMe();
	};
	const unlock = useMutation({
		mutationFn: () => {
			const body = { gems: price };
			return api.post<ActivationResult>(
				`/api/challenges/sets/${set.id}/unlock`,
				body,
				{ idempotencyKey: attempts.keyFor(scope, body) }
			);
		},
		onError: (error) => {
			attempts.settle(scope, error);
			toast.error(errorMessage(error));
			// The price or the campaign may have changed since the page loaded.
			refresh();
		},
		onSuccess: (result) => {
			attempts.done(scope);
			toast.success(`${result.setName} unlocked`, {
				description: "It counts from now on while you play on our servers.",
			});
			refresh();
		},
	});
	const gems = me?.balances.gems;
	const free = freeWords(set, nowMs);
	return (
		<div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl bg-tint p-4">
			<LockIcon
				aria-hidden="true"
				className="size-5 shrink-0 text-muted-foreground"
			/>
			<div className="min-w-48 flex-1 space-y-0.5">
				<p className="font-medium text-sm">
					{free
						? `${free} for everyone, or unlock it now`
						: "Unlock it once and it stays yours"}
				</p>
				<p className="text-muted-foreground text-sm">
					<CurrencyText>{balanceWords(gems, price)}</CurrencyText>
				</p>
			</div>
			<ConfirmButton
				busy={unlock.isPending}
				className="w-full sm:w-auto"
				confirmLabel="Unlock"
				description={`${formatNumber(price)} gems leave your balance and the campaign starts right away.`}
				// Unlocked already, while the campaigns still load again.
				disabled={
					gems === undefined || gems < price || unlock.data?.setId === set.id
				}
				onConfirm={() => unlock.mutate()}
				size="default"
				title={`Unlock ${set.name}?`}
				variant="default"
			>
				Unlock for
				<CurrencyAmount amount={price} currency="gems" />
			</ConfirmButton>
		</div>
	);
}
