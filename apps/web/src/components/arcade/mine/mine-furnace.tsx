"use client";

/** The furnace: ore in, gold bars out, credits and XP for each of them. */
import { ARCADE_PLAY_RULES } from "@hype/contracts/arcade-play-rules";
import type { MineState } from "@hype/contracts/mine";
import { MINE_RULES } from "@hype/contracts/mine-rules";
import { Button } from "@hype/ui/components/button";
import type { CSSProperties } from "react";
import { Credits, Num } from "@/components/core/num";
import { countLabel, formatCredits } from "@/lib/format";
import { GoldArt, OreIcon } from "./mine-art";
import { oreOf, oreText, smeltPlan } from "./mine-text";

/** Why the furnace is cold, or null while it can smelt. */
function coldNote(plan: ReturnType<typeof smeltPlan>): string | null {
	if (plan.weekFull) {
		return "You reached this week's limit. Your ore stays here, and the furnace pays again on Monday at 00:00 UTC.";
	}
	if (plan.dayFull) {
		return `You smelted all ${MINE_RULES.barsPerDay} bars of today. The furnace is ready again at 00:00 UTC.`;
	}
	return null;
}

export function MineFurnace({
	busy,
	grains,
	locked,
	onSmelt,
	state,
}: {
	busy: boolean;
	grains: number;
	locked: boolean;
	onSmelt: (order: { bars: number; from: number }) => void;
	state: MineState;
}) {
	const plan = smeltPlan(state, grains);
	const cold = coldNote(plan);
	const { week } = state;
	return (
		<div className="mn-furnace">
			<div className="mn-bar">
				<GoldArt className="mn-bar-art" />
				<div>
					<p className="mn-bar-title font-display font-extrabold uppercase">
						{plan.ready > 0
							? `${countLabel(plan.ready, "gold bar")} ready`
							: "Next gold bar"}
					</p>
					{cold ? (
						<p className="mn-soft">{cold}</p>
					) : (
						<p className="mn-soft tabular-nums">
							<OreIcon /> {oreText(plan.nextPrice)} ore for the next bar. It
							pays <Credits cents={MINE_RULES.barCents} /> and{" "}
							{ARCADE_PLAY_RULES.mine.actions.smelt} XP.
						</p>
					)}
				</div>
			</div>
			<div className="mn-smelt-buttons">
				<Button
					busy={busy}
					className="mn-buy mn-smelt"
					data-ready={plan.ready > 0 ? "" : undefined}
					disabled={locked || plan.ready === 0}
					onClick={() => onSmelt({ bars: 1, from: state.bars })}
				>
					Smelt 1 bar
				</Button>
				{plan.ready > 1 ? (
					<Button
						aria-label={`Smelt all ${plan.ready} bars for ${formatCredits(plan.pays, { unit: true })}`}
						className="mn-buy mn-smelt"
						data-ready=""
						disabled={locked}
						onClick={() => onSmelt({ bars: plan.ready, from: state.bars })}
					>
						Smelt all {plan.ready}: <Credits cents={plan.pays} />
					</Button>
				) : null}
			</div>
			<dl className="mn-facts tabular-nums">
				<div>
					<dt>Bars today</dt>
					<dd>
						{state.bars} of {MINE_RULES.barsPerDay}
					</dd>
				</div>
				<div>
					<dt>All bars you can smelt now take</dt>
					<dd>
						<Num value={oreOf(plan.price)} /> ore
					</dd>
				</div>
				<div>
					<dt>Arcade pay this week</dt>
					<dd>
						<Credits cents={week.paidCents} /> of{" "}
						<Credits cents={week.capCents} />
					</dd>
				</div>
			</dl>
			<span
				aria-hidden="true"
				className="mn-meter"
				style={
					{
						"--share": Math.min(1, week.paidCents / week.capCents),
					} as CSSProperties
				}
			/>
			<p className="mn-soft">
				Each bar of a day takes more ore than the last one. The mine shares one
				weekly limit with the other arcade games that pay without a stake.
			</p>
		</div>
	);
}
