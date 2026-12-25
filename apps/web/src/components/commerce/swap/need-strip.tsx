"use client";

import { Button } from "@hype/ui/components/button";
import type { Route } from "next";
import Link from "next/link";

import { CurrencyText } from "@/components/core/currency-amount";

import { ASSET_NAMES } from "./pairs";
import { assetText } from "./quote";
import type { Swap } from "./use-swap";

/**
 * Why the amount is filled in (#2057): what the player still needs for the
 * thing they came from, another way to get it, and the way back to it.
 */
export function NeedStrip({
	done = false,
	swap,
}: {
	/** A Steam trade is over: it may have covered the need. */
	done?: boolean;
	swap: Swap;
}) {
	const { need, otherWay } = swap;
	if (!need) {
		return null;
	}
	return (
		<div
			className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-tint px-4 py-2.5 text-sm"
			data-swap-need=""
		>
			<p>
				{done ? (
					"This trade is done. If you still need more, start another one."
				) : (
					<CurrencyText>{`You need ${assetText(need.currency, need.amount)} more for your purchase.`}</CurrencyText>
				)}
			</p>
			<div className="flex flex-wrap gap-2">
				{otherWay && !done ? (
					<Button
						onClick={() => swap.setPair(otherWay)}
						size="sm"
						variant="secondary"
					>
						Pay with {ASSET_NAMES[otherWay.pay]}
					</Button>
				) : null}
				{need.back ? (
					<Button
						nativeButton={false}
						render={<Link href={need.back as Route} />}
						size="sm"
						variant="outline"
					>
						Go back
					</Button>
				) : null}
			</div>
		</div>
	);
}
