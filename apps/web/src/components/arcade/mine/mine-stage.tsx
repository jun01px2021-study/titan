"use client";

/**
 * The left half of the game: the name, the ore, the rock and the helpers that
 * stand around it once they are bought.
 */
import {
	MINE_HELPERS,
	MINE_RULES,
	type MineLevels,
} from "@hype/contracts/mine-rules";
import { type CSSProperties, useId } from "react";
import { Num } from "@/components/core/num";
import { MineArt, MineLand, OreIcon } from "./mine-art";
import { MineRock } from "./mine-rock";
import { type MineNow, oreOf, oreText, rockProgress } from "./mine-text";

export function MineStage({
	blasts,
	levels,
	note,
	now,
	onHit,
	vein,
}: {
	blasts: number;
	levels: MineLevels;
	/** One line under the ore: what happened while away, or what to do next. */
	note: string | null;
	now: MineNow;
	onHit: () => boolean;
	vein: number;
}) {
	const id = useId();
	const rock = rockProgress(now.dug);
	return (
		<div className="mn-stage">
			<MineLand />
			<header className="mn-top">
				<div className="mn-name">
					<h1 className="font-display font-extrabold uppercase">
						Australium Mine
					</h1>
					<p>
						Vein {vein + 1} of {MINE_RULES.veins + 1}
					</p>
				</div>
				<div className="mn-ore">
					<p className="mn-ore-count font-display font-extrabold tabular-nums">
						<OreIcon />
						<Num value={oreOf(now.grains)} />
						<span className="mn-ore-word">ore</span>
					</p>
					<p className="mn-ore-rate tabular-nums" id={id}>
						{oreText(now.perHit)} a hit
						{now.perSecond > 0
							? `, ${now.stopped ? "0" : oreText(now.perSecond)} a second`
							: ""}
					</p>
				</div>
				<p className="mn-note" data-shown={note ? "" : undefined} role="status">
					{note}
				</p>
			</header>
			<div className="mn-yard">
				<div
					aria-hidden="true"
					className="mn-crew"
					data-still={now.stopped ? "" : undefined}
				>
					{MINE_HELPERS.map(({ id: helper }) =>
						helper !== "pickaxe" && levels[helper] > 0 ? (
							<span className="mn-mate" data-helper={helper} key={helper}>
								<MineArt of={helper} />
							</span>
						) : null
					)}
				</div>
				<MineRock
					blasts={blasts}
					describedBy={id}
					onHit={onHit}
					perHit={now.perHit}
					stage={rock.stage}
				/>
			</div>
			<div className="mn-open">
				<meter
					aria-label="How far the rock is open"
					aria-valuetext={
						rock.next === null
							? "All the way open"
							: `Picture ${rock.stage + 1} of 6`
					}
					className="sr-only"
					max={1}
					min={0}
					value={rock.share}
				/>
				<span
					aria-hidden="true"
					className="mn-meter"
					style={{ "--share": rock.share } as CSSProperties}
				/>
				<p className="tabular-nums">
					{rock.next === null ? (
						<>
							The rock is all the way open. You dug{" "}
							<Num value={oreOf(now.dug)} /> ore here.
						</>
					) : (
						<>
							More gold shows at <Num value={oreOf(rock.next)} /> ore. You dug{" "}
							<Num value={oreOf(now.dug)} />.
						</>
					)}
				</p>
			</div>
		</div>
	);
}
