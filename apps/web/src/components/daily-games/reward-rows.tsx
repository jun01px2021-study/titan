"use client";

import type { Reward } from "@hype/contracts/daily-games/types";
import { CurrencyAmount } from "@/components/core/currency-amount";
import { CurrencyIcon } from "@/components/core/currency-icon";
import { GotItems } from "@/components/inventory/got-items";
import { QualityTag } from "@/components/items/item-image";
import { ItemTile } from "@/components/items/item-tile";
import { ColouredText } from "@/components/name-tags/coloured-text";

const ICON_BOX = "flex size-11 shrink-0 items-center justify-center";

function Row({
	buttons,
	icon,
	title,
	where,
}: {
	/** What to do with an item, under its name on a phone. */
	buttons?: React.ReactNode;
	icon: React.ReactNode;
	title: React.ReactNode;
	where?: React.ReactNode;
}) {
	return (
		<li className="flex flex-wrap items-center gap-3 px-4 py-2.5">
			{icon}
			<div className="min-w-0 flex-1 font-semibold text-[15px] tabular-nums">
				{title}
			</div>
			{where ? (
				<div className="text-right text-muted-foreground text-xs tabular-nums">
					{where}
				</div>
			) : null}
			{buttons ? (
				<div className="flex flex-wrap gap-2 max-sm:w-full max-sm:pl-14">
					{buttons}
				</div>
			) : null}
		</li>
	);
}

/**
 * A payout, one row per reward: what it is and where it went, and for an
 * item what to do with it, right there (#2058). `balances` are
 * the totals after the payout; leave them out for a reward that is only
 * promised (the weekly bonus on the week card).
 */
export function RewardRows({
	balances,
	onLeave,
	rewards,
}: {
	rewards: readonly Reward[];
	balances?: { gems: number; xp: number };
	/** Closes the window the rows are in. */
	onLeave?: () => void;
}) {
	return (
		<ul className="space-y-1">
			{rewards.map((reward) => {
				if (reward.kind === "item") {
					return (
						<Row
							buttons={
								balances ? (
									<GotItems
										act="secondary"
										items={[
											{
												copyId: reward.item.copyId ?? null,
												itemId: reward.item.id,
											},
										]}
										link="ghost"
										onLeave={onLeave}
										size="sm"
									/>
								) : null
							}
							icon={
								<ItemTile
									item={{ ...reward.item, itemId: reward.item.id }}
									size={44}
								/>
							}
							key={reward.item.id}
							title={
								<>
									<ColouredText text={reward.item.name} />
									<QualityTag className="flex" quality={reward.item.quality} />
								</>
							}
							where={balances ? null : "Goes to your inventory"}
						/>
					);
				}
				const gems = reward.kind === "gems";
				const total = gems ? balances?.gems : balances?.xp;
				return (
					<Row
						icon={
							<span className={ICON_BOX}>
								<CurrencyIcon
									className="size-8 scale-100"
									currency={gems ? "gems" : "xp"}
								/>
							</span>
						}
						key={reward.kind}
						title={
							<CurrencyAmount
								amount={reward.amount}
								currency={gems ? "gems" : "xp"}
								sign="+"
							/>
						}
						where={
							total === undefined ? null : (
								<>
									You now have{" "}
									<CurrencyAmount
										amount={total}
										currency={gems ? "gems" : "xp"}
									/>
								</>
							)
						}
					/>
				);
			})}
		</ul>
	);
}
