"use client";

// Refined Metal that staff send by hand: the way to withdraw while Titan Bot
// does not deliver yet. The page shows it only until bot delivery opens (#524).

import { Button } from "@hype/ui/components/button";
import { Input } from "@hype/ui/components/input";
import { cn } from "@hype/ui/lib/utils";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";

import { ConfirmDialog } from "@/components/core/confirm-button";
import { CurrencyAmount } from "@/components/core/currency-amount";
import { Num } from "@/components/core/num";
import { api } from "@/lib/api-client";
import { formatNumber } from "@/lib/format";
import { toast } from "@/lib/toast";

import { ConvertRow, useAmount } from "../exchange/convert-cards";
import {
	dailyLeft,
	useWithdrawRequirements,
} from "../exchange/withdraw-requirements";
import { useAttemptKeys, useInvalidateCommerce } from "../hooks";
import type { CommerceMeta, ExchangeOrder, ExchangeOverview } from "../types";
import { toastError } from "../use-api-error";

export function MetalForm({
	className,
	data,
	meta,
	onPlaced,
}: {
	className?: string;
	data: ExchangeOverview;
	meta: CommerceMeta;
	/** The order is in: its card shows on the page. */
	onPlaced?: () => void;
}) {
	const per = meta.withdrawGemsPerRefined;
	const requirements = useWithdrawRequirements();
	const allowed = requirements.data?.allowed ?? false;
	const max = Math.max(
		0,
		Math.min(
			Math.floor(data.wallets.gems / per),
			data.stock.refined.quantity,
			dailyLeft(requirements.data)
		)
	);
	const amount = useAmount(max);
	const scope = `withdraw:${amount.n}`;
	const attempts = useAttemptKeys();
	// The gems leave once the order is placed: ask first (#523).
	const [confirming, setConfirming] = useState(false);
	const invalidate = useInvalidateCommerce();
	const withdraw = useMutation({
		mutationFn: () =>
			api.post<{ order: ExchangeOrder }>(
				"/api/commerce/exchange/withdraw",
				{ refined: amount.n },
				{ idempotencyKey: attempts.keyFor(scope) }
			),
		onError: (e) => {
			attempts.settle(scope, e);
			toastError(e);
		},
		onSuccess: () => {
			toast.success(
				"Order placed. You'll receive a trade offer within 24 hours."
			);
			attempts.done(scope);
			amount.setRaw("");
			invalidate();
			onPlaced?.();
		},
	});
	const give = <CurrencyAmount amount={amount.n * per} currency="gems" />;
	const get = `${formatNumber(amount.n)} Refined`;
	return (
		<div className={cn("space-y-3", className)}>
			<ConvertRow
				get={get}
				give={give}
				input={
					<Input
						aria-label="Refined metal"
						inputMode="numeric"
						onChange={(e) => amount.setRaw(e.target.value)}
						placeholder="Refined metal"
						type="number"
						value={amount.raw}
					/>
				}
			/>
			<p className="text-muted-foreground text-xs tabular-nums">
				<CurrencyAmount amount={per} currency="gems" /> = 1 Refined, fee
				included. You can withdraw up to <Num value={max} />. There are{" "}
				<Num value={data.pendingQueue} /> orders in the queue.
			</p>
			<Button
				busy={withdraw.isPending}
				className="w-full"
				disabled={!(allowed && amount.valid && data.hasTradeUrl)}
				onClick={() => setConfirming(true)}
			>
				{data.wallets.gems < per ? "Not enough gems" : "Withdraw Refined Metal"}
			</Button>
			<ConfirmDialog
				body={<ConvertRow get={get} give={give} input={null} />}
				confirmLabel="Place order"
				description="The gems leave your balance as soon as you place the order. Staff send the metal to your Steam trade URL within 24 hours."
				onConfirm={() => withdraw.mutate()}
				onOpenChange={setConfirming}
				open={confirming && amount.valid}
				title={`Withdraw ${formatNumber(amount.n)} Refined for ${formatNumber(amount.n * per)} gems?`}
			/>
		</div>
	);
}
