"use client";

import type { HireMine } from "@hype/contracts/hire";
import { HIRE_KIND_TEXT } from "@hype/contracts/hire-rules";

import { ConfirmButton } from "@/components/core/confirm-button";
import { CurrencyAmount } from "@/components/core/currency-amount";

import { OfferDialog } from "./offer-form";
import { useCloseOffer } from "./use-hire";

/** My offer: make it, change it, take it down. */
export function MyOffer({
	feePercent,
	mine,
}: {
	feePercent: number;
	mine: HireMine;
}) {
	const close = useCloseOffer();
	const { offer } = mine;
	return (
		<section
			aria-label="My offer"
			className="space-y-3 rounded-2xl bg-card p-4 sm:p-5"
		>
			<h2 className="font-semibold">My offer</h2>
			{offer ? (
				<div className="space-y-1 text-sm">
					<p className="font-medium">{HIRE_KIND_TEXT[offer.kind]}</p>
					<p>
						<CurrencyAmount amount={offer.pricePerMinute} currency="gems" /> per
						minute, {offer.minMinutes} to {offer.maxMinutes} minutes
					</p>
					{offer.note ? (
						<p className="wrap-anywhere text-muted-foreground">{offer.note}</p>
					) : null}
					<p className="text-muted-foreground text-xs">
						{offer.online
							? "You are on the Idle server, so others can take it."
							: "Join the Idle server so others can take it."}
					</p>
				</div>
			) : (
				<p className="text-muted-foreground text-sm">
					Stand as a target for gems, or pay someone to stand for you. In the
					game, type !farmmarket on the Idle server.
				</p>
			)}
			<div className="flex flex-wrap gap-2">
				<OfferDialog feePercent={feePercent} mine={mine} />
				{offer ? (
					<ConfirmButton
						busy={close.isPending}
						confirmLabel="Take down"
						description="Nobody can take it any more. A job you already have goes on."
						onConfirm={() => close.mutate(undefined)}
						title="Take your offer down?"
					>
						Take down
					</ConfirmButton>
				) : null}
			</div>
		</section>
	);
}
