"use client";

/** The basket: sell a catch, sell them all, or throw one back. */
import { ARCADE_PLAY_RULES } from "@hype/contracts/arcade-play-rules";
import type { FishingItem, FishingState } from "@hype/contracts/fishing";
import { fishingCatch } from "@hype/contracts/fishing-catches";
import {
	byPrice,
	FISHING_RULES,
	formatGrams,
} from "@hype/contracts/fishing-rules";
import { Button } from "@hype/ui/components/button";
import { Undo2Icon } from "lucide-react";
import type { CSSProperties } from "react";
import { Credits } from "@/components/core/num";
import { ResetClock } from "@/components/core/reset-clock";
import { formatCredits } from "@/lib/format";
import { CatchArt } from "./fishing-art";
import { sellPlan } from "./fishing-text";
import type { BasketOrder } from "./use-fishing";

function EmptyBasket() {
	return (
		<div className="op-empty">
			<p className="op-empty-title font-display font-extrabold uppercase">
				Your basket is empty
			</p>
			<ol>
				<li>Cast, and strike when the float goes under.</li>
				<li>Hold the button to reel in. Let go when it runs.</li>
				<li>Sell what you land. A heavier one pays more.</li>
			</ol>
			<p className="op-soft">
				Want more time? Turn on Calm line. It pulls softer, and you tap instead
				of holding the button.
			</p>
		</div>
	);
}

function Item({
	fits,
	item,
	locked,
	onRelease,
	onSell,
}: {
	/** False when the week's limit has no room for it. */
	fits: boolean;
	item: FishingItem;
	locked: boolean;
	onRelease: (order: BasketOrder) => void;
	onSell: (order: BasketOrder) => void;
}) {
	const { name, rarity } = fishingCatch(item.catchId);
	const words = `${name}, ${formatGrams(item.grams)}`;
	const order = { ids: [item.id] };
	return (
		<li className="op-item" data-rarity={rarity}>
			<span className="op-item-art">
				<CatchArt of={item.catchId} />
			</span>
			<div className="op-item-words">
				<p className="op-item-name">{name}</p>
				<p className="op-soft tabular-nums">
					<span className="op-rarity">{rarity}</span> {formatGrams(item.grams)}
				</p>
			</div>
			<Button
				aria-label={`Throw back: ${words}`}
				className="op-back"
				disabled={locked}
				onClick={() => onRelease(order)}
				size="icon"
				title="Throw back"
				variant="ghost"
			>
				<Undo2Icon aria-hidden="true" />
			</Button>
			<Button
				aria-label={`Sell for ${formatCredits(item.cents, { unit: true })}: ${words}`}
				className="op-sell tabular-nums"
				disabled={locked || !fits}
				onClick={() => onSell(order)}
			>
				<Credits cents={item.cents} />
			</Button>
		</li>
	);
}

export function FishingBasket({
	locked,
	onRelease,
	onSell,
	selling,
	state,
}: {
	locked: boolean;
	onRelease: (order: BasketOrder) => void;
	onSell: (order: BasketOrder) => void;
	selling: boolean;
	state: FishingState;
}) {
	const { basket, week } = state;
	const plan = sellPlan(state);
	const left = week.capCents - week.paidCents;
	return (
		<div className="op-basket">
			{basket.length === 0 ? (
				<EmptyBasket />
			) : (
				<>
					<div className="op-list-head">
						<p className="tabular-nums">
							{basket.length} of {FISHING_RULES.basket}
						</p>
						<Button
							busy={selling}
							className="op-sell op-sell-all"
							disabled={locked || plan.cents === 0}
							onClick={() => onSell({})}
						>
							{plan.waits ? "Sell what fits" : "Sell all"}:{" "}
							<Credits cents={plan.cents} />
						</Button>
					</div>
					{plan.waits ? (
						<p className="op-note">
							{left > 0
								? "You are close to this week's limit, so not everything fits."
								: "You reached this week's limit."}{" "}
							The rest stays in your basket until <ResetClock weekday={1} />.
						</p>
					) : null}
					<ul>
						{[...basket].sort(byPrice).map((item) => (
							<Item
								fits={item.cents <= left}
								item={item}
								key={item.id}
								locked={locked}
								onRelease={onRelease}
								onSell={onSell}
							/>
						))}
					</ul>
				</>
			)}
			<div className="op-week">
				<p className="tabular-nums">
					<span>Arcade pay this week</span>
					<span>
						<Credits cents={week.paidCents} /> of{" "}
						<Credits cents={week.capCents} />
					</span>
				</p>
				<span
					aria-hidden="true"
					className="op-meter"
					style={
						{
							"--at": Math.min(1, week.paidCents / week.capCents),
						} as CSSProperties
					}
				/>
				<p className="op-soft">
					Each catch you sell also pays {ARCADE_PLAY_RULES.fishing.actions.sell}{" "}
					XP. The pond shares one weekly limit with the other arcade games that
					pay without a stake.
				</p>
			</div>
		</div>
	);
}
