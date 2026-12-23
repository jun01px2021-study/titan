"use client";

import { cn } from "@hype/ui/lib/utils";
import type { ReactNode } from "react";
import { PlusCrest } from "@/components/commerce/plus-crest";
import { CurrencyAmount } from "@/components/core/currency-amount";
import { type Currency, CurrencyIcon } from "@/components/core/currency-icon";
import { fromBasic } from "@/components/items/preview/preview-from";
import { RewardItem } from "@/components/items/reward-item";

import { rewardText } from "./hub-words";
import type { HubReward } from "./types";

const ICONS: Partial<Record<HubReward["kind"], Currency>> = {
	battlepassXp: "battlepass-xp",
	credits: "credits",
	gems: "gems",
	luckycoins: "luckycoins",
	xp: "xp",
};

const CHIP =
	"inline-flex h-7 items-center gap-1.5 rounded-md bg-tint pr-2 pl-1.5 font-semibold text-xs tabular-nums";

/** The same chip in the panel of the contract the player holds (#1667). */
const BIG_CHIP =
	"inline-flex min-h-10 items-center gap-2 rounded-lg bg-tint py-1 pr-3 pl-2 font-bold text-base tabular-nums";

function RewardChip({ big, reward }: { big: boolean; reward: HubReward }) {
	const chip = big ? BIG_CHIP : CHIP;
	const icon = big ? "size-6" : "size-4";
	const currency = ICONS[reward.kind];
	if (
		currency === "credits" ||
		currency === "gems" ||
		currency === "luckycoins"
	) {
		return (
			<li className={chip}>
				<CurrencyAmount
					amount={reward.amount}
					currency={currency}
					iconClassName={icon}
				/>
			</li>
		);
	}
	if (reward.item) {
		return (
			<li className={chip}>
				<RewardItem
					item={{ ...fromBasic(reward.item), count: reward.amount }}
					label={rewardText(reward)}
				/>
			</li>
		);
	}
	let art: ReactNode = null;
	if (reward.kind === "plus") {
		art = <PlusCrest className={icon} size={big ? 24 : 16} tier="gold" />;
	} else if (currency) {
		art = <CurrencyIcon className={icon} currency={currency} />;
	}
	return (
		<li className={chip}>
			{art}
			{rewardText(reward)}
		</li>
	);
}

/** What a contract pays, as a row of chips: currency art or item art + text. */
export function RewardRow({
	rewards,
	label = "Rewards",
	big = false,
	className,
}: {
	/** Larger chips, for the contract the player holds. */
	big?: boolean;
	rewards: HubReward[];
	label?: string;
	className?: string;
}) {
	if (rewards.length === 0) {
		return null;
	}
	return (
		<ul
			aria-label={label}
			className={cn("flex flex-wrap", big ? "gap-2" : "gap-1.5", className)}
		>
			{rewards.map((reward) => (
				<RewardChip big={big} key={rewardText(reward)} reward={reward} />
			))}
		</ul>
	);
}
