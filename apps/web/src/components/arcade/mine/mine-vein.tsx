"use client";

/** A full mine can be blasted open: everything goes, and digging is faster. */
import type { MineState } from "@hype/contracts/mine";
import {
	MINE_HELPER_IDS,
	MINE_RULES,
	mineIsFull,
} from "@hype/contracts/mine-rules";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { type CSSProperties, useState } from "react";
import { MineArt } from "./mine-art";
import { levelsIn } from "./mine-text";

const ALL_LEVELS = MINE_HELPER_IDS.length * MINE_RULES.levels;

export function MineVein({
	busy,
	locked,
	onBlast,
	state,
}: {
	busy: boolean;
	locked: boolean;
	/** Resolves once the mine is open; the dialog closes then. */
	onBlast: () => Promise<unknown>;
	state: MineState;
}) {
	const [asking, setAsking] = useState(false);
	const have = levelsIn(state.levels);
	const last = state.vein >= MINE_RULES.veins;
	const ready = !last && mineIsFull(state.levels);
	const faster = state.vein * MINE_RULES.veinPercent;
	return (
		<div className="mn-furnace">
			<div className="mn-bar">
				<MineArt className="mn-bar-art" of="payload" />
				<div>
					<p className="mn-bar-title font-display font-extrabold uppercase">
						{last ? "The richest vein" : "Blast a new vein"}
					</p>
					<p className="mn-soft">
						{last
							? `You opened every vein. All digging is ${faster} % faster.`
							: `Bring every helper to level ${MINE_RULES.levels}, then blast the mine open. In the new vein all digging is ${MINE_RULES.veinPercent} % faster.`}
					</p>
				</div>
			</div>
			<dl className="mn-facts tabular-nums">
				<div>
					<dt>Helper levels</dt>
					<dd>
						{have} of {ALL_LEVELS}
					</dd>
				</div>
				<div>
					<dt>Faster digging now</dt>
					<dd>{faster} %</dd>
				</div>
			</dl>
			<span
				aria-hidden="true"
				className="mn-meter"
				style={{ "--share": have / ALL_LEVELS } as CSSProperties}
			/>
			{last ? null : (
				<Button
					className="mn-buy mn-smelt"
					data-ready={ready ? "" : undefined}
					disabled={locked || !ready}
					onClick={() => setAsking(true)}
				>
					Blast the mine open
				</Button>
			)}
			<Dialog onOpenChange={setAsking} open={asking}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Blast the mine open?</DialogTitle>
						<DialogDescription>
							You start a new vein with no ore and no helpers. All digging is{" "}
							{faster + MINE_RULES.veinPercent} % faster there, for good. Smelt
							your ore first if you still can.
						</DialogDescription>
					</DialogHeader>
					<div className="flex flex-wrap justify-end gap-2">
						<DialogClose render={<Button size="lg" variant="outline" />}>
							Not yet
						</DialogClose>
						<Button
							busy={busy}
							disabled={locked}
							onClick={() =>
								onBlast().then(
									() => setAsking(false),
									() => setAsking(false)
								)
							}
							size="lg"
						>
							Blast it open
						</Button>
					</div>
				</DialogContent>
			</Dialog>
		</div>
	);
}
