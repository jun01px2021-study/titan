"use client";

import type { MineState } from "@hype/contracts/mine";
/** The helpers: what each one digs, its level and the price of the next ones. */
import {
	MINE_HELPERS,
	MINE_RULES,
	type MineHelper,
	type MineHelperId,
	mineHitGrains,
} from "@hype/contracts/mine-rules";
import { Button } from "@hype/ui/components/button";
import { ToggleGroup, ToggleGroupItem } from "@hype/ui/components/toggle-group";
import { useState } from "react";
import { MineArt, OreIcon } from "./mine-art";
import {
	BUY_STEPS,
	type BuyStep,
	buyPlan,
	helperGrains,
	oreText,
} from "./mine-text";

/** What a screen reader says; each starts with what the button shows. */
const STEP_NAMES: Record<BuyStep, string> = {
	"1": "+1 level",
	"10": "+10 levels",
	max: "Max, as many levels as your ore is enough for",
};

export interface MineOrder {
	count: number;
	from: number;
	helper: MineHelperId;
}

/** What the helper does now, and what one more level adds. */
function helperLine({ id }: MineHelper, state: MineState): string {
	const level = state.levels[id];
	if (id === "pickaxe") {
		return `Your hits dig ${oreText(mineHitGrains(state.levels, state.vein))} ore each`;
	}
	if (level === 0) {
		return `Digs ${oreText(helperGrains(id, 1, state.vein))} ore a second`;
	}
	return `Digs ${oreText(helperGrains(id, level, state.vein))} ore a second, ${oreText(helperGrains(id, 1, state.vein))} a level`;
}

function HelperRow({
	busy,
	grains,
	helper,
	locked,
	onBuy,
	state,
	step,
}: {
	busy: boolean;
	grains: number;
	helper: MineHelper;
	locked: boolean;
	onBuy: (order: MineOrder) => void;
	state: MineState;
	step: BuyStep;
}) {
	const level = state.levels[helper.id];
	const plan = buyPlan(helper.id, level, grains, step);
	const first = level === 0 && plan.count === 1;
	return (
		<li className="mn-helper" data-owned={level > 0 ? "" : undefined}>
			<span className="mn-helper-art">
				<MineArt of={helper.id} />
			</span>
			<div className="mn-helper-words">
				<p className="mn-helper-name font-display font-extrabold uppercase">
					{helper.name}
					<span className="mn-level tabular-nums">
						Level {level}
						<span className="sr-only"> of {MINE_RULES.levels}</span>
					</span>
				</p>
				<p className="mn-soft tabular-nums">{helperLine(helper, state)}</p>
			</div>
			{plan.full ? (
				<p className="mn-top-level font-display font-extrabold uppercase">
					Top level
				</p>
			) : (
				<Button
					busy={busy}
					className="mn-buy"
					data-ready={plan.ready ? "" : undefined}
					disabled={locked || !plan.ready}
					onClick={() =>
						onBuy({ count: plan.count, from: level, helper: helper.id })
					}
				>
					<span className="mn-buy-count">
						{first ? "Buy" : `+${plan.count}`}
					</span>
					<span className="sr-only">
						{first ? "" : `${plan.count === 1 ? "level" : "levels"} of `}
						{helper.name} for
					</span>
					<span className="mn-buy-price tabular-nums">
						<OreIcon />
						{oreText(plan.price)}
					</span>
					<span className="sr-only">ore</span>
				</Button>
			)}
		</li>
	);
}

export function MineHelpers({
	buying,
	grains,
	locked,
	onBuy,
	state,
}: {
	/** The helper whose levels are being bought now. */
	buying: MineHelperId | null;
	/** The ore the page shows now. */
	grains: number;
	locked: boolean;
	onBuy: (order: MineOrder) => void;
	state: MineState;
}) {
	const [step, setStep] = useState<BuyStep>("1");
	return (
		<div className="mn-list">
			<div className="mn-list-head">
				<p className="mn-soft">
					Helpers dig up to {MINE_RULES.idleHours} hours while you are away.
				</p>
				<ToggleGroup
					aria-label="Levels to buy at once"
					className="mn-steps"
					onValueChange={(value) => {
						const next = BUY_STEPS.find((one) => one === value[0]);
						if (next) {
							setStep(next);
						}
					}}
					spacing={1}
					value={[step]}
				>
					{BUY_STEPS.map((one) => (
						<ToggleGroupItem
							aria-label={STEP_NAMES[one]}
							className="mn-step tabular-nums"
							key={one}
							value={one}
						>
							{one === "max" ? "Max" : `+${one}`}
						</ToggleGroupItem>
					))}
				</ToggleGroup>
			</div>
			<ul>
				{MINE_HELPERS.map((helper) => (
					<HelperRow
						busy={buying === helper.id}
						grains={grains}
						helper={helper}
						key={helper.id}
						locked={locked}
						onBuy={onBuy}
						state={state}
						step={step}
					/>
				))}
			</ul>
		</div>
	);
}
