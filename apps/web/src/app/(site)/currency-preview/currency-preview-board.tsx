"use client";

import { Button } from "@hype/ui/components/button";
import { useState } from "react";

import { CoinToss } from "@/components/coinflip/coin-toss";
import { SIDE_LABEL } from "@/components/coinflip/lib";
import type { Side } from "@/components/coinflip/types";
import { Coin3D, type Coin3DCurrency } from "@/components/core/coin/coin-3d";
import { CurrencyIcon } from "@/components/core/currency-icon";
import { PageContainer, PageHeader } from "@/components/site/page-header";

const ROWS: { currency: Coin3DCurrency; label: string }[] = [
	{ currency: "credits", label: "Credits" },
	{ currency: "luckycoins", label: "Lucky coins" },
	{ currency: "gems", label: "Gems" },
	{ currency: "tickets", label: "Reward tickets" },
];

const SIDES: Side[] = [1, 2];

/**
 * The coinflip coin in each of its moves: waiting for a second player, a
 * settled flip on either side (tossed once, then Replay), and a toss you can
 * start (to the side you pick).
 * A toss from the waiting coin is the page's own case: someone joins a
 * lobby that is open. A toss straight after another starts a fresh coin.
 */
function FlipCoinPreview() {
	const [toss, setToss] = useState<{ round: number; side: Side | null }>({
		round: 0,
		side: null,
	});
	return (
		<section className="mt-4 rounded-xl bg-card p-6" data-flip-preview>
			<h2 className="font-display font-extrabold text-lg uppercase">
				Coinflip coin
			</h2>
			<ul className="mt-4 grid gap-6 sm:grid-cols-4">
				<li className="flex flex-col items-center gap-2" data-move="idle">
					<CoinToss result="" side={null} />
					<p className="text-muted-foreground text-sm">Waiting</p>
				</li>
				{SIDES.map((side) => (
					<li
						className="flex flex-col items-center gap-2"
						data-move={`side-${side}`}
						key={side}
					>
						<CoinToss result={`${SIDE_LABEL[side]} wins.`} side={side} />
					</li>
				))}
				<li className="flex flex-col items-center gap-2" data-move="toss">
					<CoinToss
						key={toss.round}
						result={toss.side === null ? "" : `${SIDE_LABEL[toss.side]} wins.`}
						side={toss.side}
					/>
					<div className="flex flex-wrap justify-center gap-2">
						{SIDES.map((side) => (
							<Button
								key={side}
								onClick={() =>
									setToss((t) => ({
										round: t.side === null ? t.round : t.round + 1,
										side,
									}))
								}
								size="sm"
								variant="secondary"
							>
								Toss {SIDE_LABEL[side]}
							</Button>
						))}
						<Button
							onClick={() =>
								setToss((t) => ({ round: t.round + 1, side: null }))
							}
							size="sm"
							variant="ghost"
						>
							Wait
						</Button>
					</div>
				</li>
			</ul>
		</section>
	);
}

export function CurrencyPreviewBoard() {
	return (
		<PageContainer>
			<PageHeader
				description="Live 3D, spinning icon and still, for each currency, and the coinflip coin."
				title="Currency preview"
			/>
			<ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
				{ROWS.map(({ currency, label }) => (
					<li
						className="flex flex-col items-center gap-4 rounded-xl bg-card p-6"
						data-currency={currency}
						key={currency}
					>
						<Coin3D currency={currency} label={label} size={160} />
						<div className="flex items-end gap-4">
							<Coin3D currency={currency} size={44} />
							<Coin3D currency={currency} size={30} />
							<CurrencyIcon className="size-5" currency={currency} spin />
							<CurrencyIcon className="size-4" currency={currency} />
						</div>
						<p className="font-display font-extrabold text-lg uppercase">
							{label}
						</p>
					</li>
				))}
			</ul>
			<FlipCoinPreview />
		</PageContainer>
	);
}
