"use client";

/**
 * /arcade/mine: the player's own mine, from the server (`/api/mine` of
 * apps/server). Every rule and number is the server's: the page shows the last
 * answer and counts the helpers and the hits up between answers.
 */
import "./mine.css";
import "./mine-panel.css";

import type { MineState } from "@hype/contracts/mine";
import { mineHelper, mineIsFull } from "@hype/contracts/mine-rules";
import {
	Tabs,
	TabsContent,
	TabsList,
	TabsTrigger,
} from "@hype/ui/components/tabs";
import { useState } from "react";
import { PAGE_FLUSH } from "@/components/site/page-header";
import { useNow } from "@/hooks/use-now";
import { playTf2Sound } from "@/lib/tf2-sound-player";
import { MineFurnace } from "./mine-furnace";
import { MineHelpers, type MineOrder } from "./mine-helpers";
import { MINE_PAGE } from "./mine-page";
import { MineStage } from "./mine-stage";
import {
	type MineNow,
	mineNow,
	oreText,
	smeltPlan,
	spanText,
} from "./mine-text";
import { MineVein } from "./mine-vein";
import { useMine } from "./use-mine";

/** Away for less than this is not worth a line. */
const AWAY_S = 300;

/** The one line under the ore. */
function noteOf(state: MineState, now: MineNow): string | null {
	const { away } = state;
	if (now.stopped) {
		return away.grains > 0
			? `Your helpers dug ${oreText(away.grains)} ore, then stopped after 8 hours. Hit the rock to start them again.`
			: "Your helpers stopped after 8 hours. Hit the rock to start them again.";
	}
	if (away.seconds >= AWAY_S && away.grains > 0) {
		return `Your helpers dug ${oreText(away.grains)} ore in the last ${spanText(away.seconds)}.`;
	}
	if (state.dug === 0 && state.vein === 0) {
		return "Hit the rock. Your ore buys helpers that dig for you.";
	}
	return null;
}

export function MineGame({ initial }: { initial: MineState }) {
	const { answeredAt, blast, buy, hit, smelt, state, unseen } =
		useMine(initial);
	const clock = useNow();
	const [blasts, setBlasts] = useState(0);
	const now = mineNow(state, clock - answeredAt, unseen);
	const locked = buy.isPending || smelt.isPending || blast.isPending;
	const { ready } = smeltPlan(state, now.grains);

	const onBuy = (order: MineOrder) =>
		buy.mutate(order, {
			onSuccess: (result) => {
				const full = mineIsFull(result.state.levels);
				playTf2Sound(full ? "map-finished" : "upgrade", { volume: 0.7 });
			},
		});
	const onSmelt = (order: { bars: number; from: number }) =>
		smelt.mutate(order, { onSuccess: () => playTf2Sound("coins") });
	const onBlast = () =>
		blast.mutateAsync(state.vein).then(() => {
			setBlasts((count) => count + 1);
			playTf2Sound("explosion");
		});

	const bought = buy.data;
	const said =
		bought && buy.variables
			? `${mineHelper(buy.variables.helper).name} is at level ${bought.state.levels[buy.variables.helper]}.`
			: "";

	return (
		<div className={MINE_PAGE} data-shell-wide="" {...PAGE_FLUSH}>
			<section aria-label="Australium Mine" className="mn-scene md:rounded-2xl">
				<div className="mn-grid">
					<MineStage
						blasts={blasts}
						levels={state.levels}
						note={noteOf(state, now)}
						now={now}
						onHit={hit}
						vein={state.vein}
					/>
					<Tabs className="mn-panel" defaultValue="helpers">
						<TabsList className="mn-tabs">
							<TabsTrigger className="mn-tab" value="helpers">
								Helpers
							</TabsTrigger>
							<TabsTrigger className="mn-tab" value="furnace">
								Furnace
								{ready > 0 ? (
									<span className="mn-count tabular-nums">
										{ready}
										<span className="sr-only"> bars ready</span>
									</span>
								) : null}
							</TabsTrigger>
							<TabsTrigger className="mn-tab" value="vein">
								New vein
							</TabsTrigger>
						</TabsList>
						<TabsContent className="mn-panel-body" value="helpers">
							<MineHelpers
								buying={buy.isPending ? (buy.variables?.helper ?? null) : null}
								grains={now.grains}
								locked={locked}
								onBuy={onBuy}
								state={state}
							/>
						</TabsContent>
						<TabsContent className="mn-panel-body" value="furnace">
							<MineFurnace
								busy={smelt.isPending}
								grains={now.grains}
								locked={locked}
								onSmelt={onSmelt}
								state={state}
							/>
						</TabsContent>
						<TabsContent className="mn-panel-body" value="vein">
							<MineVein
								busy={blast.isPending}
								locked={locked}
								onBlast={onBlast}
								state={state}
							/>
						</TabsContent>
					</Tabs>
				</div>
				<p className="sr-only" role="status">
					{said}
				</p>
			</section>
		</div>
	);
}
