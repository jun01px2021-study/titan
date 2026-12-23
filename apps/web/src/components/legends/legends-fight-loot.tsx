"use client";

import type { Legend } from "@hype/contracts/legends-hunt";
import {
	LEGEND_LOOT_FINAL_BLOW,
	LEGEND_LOOT_PLACES,
	LEGEND_LOOT_REST,
	type LegendLootPlace,
	legendLootCredits,
	legendLootFloor,
	legendLootMultiplier,
	legendLootPlace,
} from "@hype/contracts/legends-loot";
import { fullNumber } from "@hype/contracts/number-format";

import { CurrencyAmount } from "@/components/core/currency-amount";
import { ItemPicture } from "@/components/items/item-picture";

import { type LegendYou, useLegendYou } from "./legends-me";
import "./legends-fight-loot.css";

/** Every rarity of the sure chest has this one picture. */
const CHEST_IMAGE = "images/items/miscellaneous/chest.png";

/** "#1", "#2 and #3", "#4 to #10". */
function placeText({ from, to }: LegendLootPlace): string {
	if (to === null || to === from) {
		return `#${from}`;
	}
	return to === from + 1 ? `#${from} and #${to}` : `#${from} to #${to}`;
}

/** "3 random items or chests, one an Epic item or better". */
function rollsText({ itemAtLeast, rolls }: LegendLootPlace): string {
	const text = `${rolls} random items or chests`;
	if (!itemAtLeast) {
		return text;
	}
	const article = itemAtLeast === "Epic" ? "an" : "a";
	return `${text}, one ${article} ${itemAtLeast} item or better`;
}

/** The viewer's place and what it pays if the legend fell now. */
function LootYou({ legend, you }: { legend: Legend; you: LegendYou }) {
	const toGo = legendLootFloor(legend.maxHealth) - you.damage;
	if (toGo > 0 || !you.rank) {
		return (
			<p className="rotl-loot-you">
				Deal {fullNumber(Math.max(1, toGo))} more damage to get loot.
			</p>
		);
	}
	const credits =
		legendLootCredits(legend.slot, you.rank, you.damage) +
		(you.finalBlow ? LEGEND_LOOT_FINAL_BLOW : 0);
	return (
		<p className="rotl-loot-you">
			You are #{fullNumber(you.rank)} now, which pays{" "}
			<CurrencyAmount amount={credits} currency="credits" />
		</p>
	);
}

/** The loot by place, with the viewer's own place lit. */
export function LootPlaces({
	legend,
	you,
}: {
	legend: Legend;
	you?: LegendYou;
}) {
	const more = legendLootMultiplier(legend.slot);
	const floor = legendLootFloor(legend.maxHealth);
	const rank = you && you.damage >= floor ? you.rank : null;
	const mine = rank ? legendLootPlace(rank) : null;
	const rest = LEGEND_LOOT_REST;
	const titleId = "rotl-loot-title";
	return (
		<section aria-labelledby={titleId} className="rotl-board-card rotl-loot">
			<header className="rotl-board-head">
				<h4 id={titleId}>Loot when it falls</h4>
				<p>Paid once, by your damage place.</p>
			</header>
			{you ? <LootYou legend={legend} you={you} /> : null}
			<ol className="rotl-loot-places">
				{LEGEND_LOOT_PLACES.map((place) => (
					<li
						aria-current={mine?.from === place.from ? "true" : undefined}
						key={place.from}
					>
						<b>{placeText(place)}</b>
						<span className="rotl-loot-credits">
							<CurrencyAmount
								amount={Math.round(place.credits * more)}
								currency="credits"
							/>
						</span>
						<span className="rotl-loot-chest">
							<ItemPicture
								alt=""
								className="size-8"
								item={{
									image: CHEST_IMAGE,
									itemId: null,
									name: `${place.crate} Chest`,
									quality: place.crate,
								}}
								preview={false}
								size={32}
							/>
							{place.crate} Chest
						</span>
						<span className="rotl-loot-rolls">{rollsText(place)}</span>
					</li>
				))}
				<li aria-current={rank && !mine ? "true" : undefined}>
					<b>Everyone else</b>
					<span className="rotl-loot-credits">
						<CurrencyAmount
							amount={Math.round(rest.credits * more)}
							currency="credits"
						/>
						<span>to</span>
						<CurrencyAmount
							amount={Math.round(rest.creditsMax * more)}
							currency="credits"
						/>
					</span>
					<span className="rotl-loot-rolls" data-wide="">
						<CurrencyAmount
							amount={Math.round(rest.creditsPerStep * more)}
							currency="credits"
						/>{" "}
						more for every {fullNumber(rest.damageStep)} damage, and 1 random
						reward
					</span>
				</li>
			</ol>
			<p className="rotl-board-note">
				Everyone with at least {fullNumber(floor)} damage gets loot, and the{" "}
				{legend.name} trading card. The final blow pays{" "}
				<CurrencyAmount amount={LEGEND_LOOT_FINAL_BLOW} currency="credits" /> on
				top.
			</p>
		</section>
	);
}

/**
 * What the legend on the stage drops when it falls (#1779), before it falls:
 * the same table the payout uses, next to the viewer's place now.
 */
export function FightLoot({ legend }: { legend: Legend }) {
	const { you } = useLegendYou(legend.slot);
	return <LootPlaces legend={legend} you={you} />;
}
