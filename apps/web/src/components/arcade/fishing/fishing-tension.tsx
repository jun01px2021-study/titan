"use client";

/** The fight in numbers: how tight the line is, how far out the catch is. */
import { REEL, type ReelState } from "@hype/contracts/fishing-reel";
import type { CSSProperties } from "react";
import { reelCue } from "./fishing-text";

const share = (value: number) => Math.min(1, Math.max(0, value));

export function FishingTension({ fight }: { fight: ReelState }) {
	const { text, tone } = reelCue(fight);
	const tension = share(fight.tension / REEL.snap);
	const near = share(1 - fight.line / REEL.line);
	return (
		<div className="op-fight" data-tone={tone}>
			<p
				aria-live="assertive"
				className="op-cue font-display font-extrabold uppercase"
				role="status"
			>
				{text}
			</p>
			<meter
				aria-label="Line tension"
				className="sr-only"
				max={1}
				value={tension}
			/>
			<div
				aria-hidden="true"
				className="op-tension"
				style={{ "--at": tension } as CSSProperties}
			>
				<i />
			</div>
			<p aria-hidden="true" className="op-ends">
				<span>Slack</span>
				<span>Snaps</span>
			</p>
			<div
				aria-hidden="true"
				className="op-near"
				style={{ "--at": near } as CSSProperties}
			/>
			<p className="op-near-text tabular-nums">
				{Math.round(near * 100)}% reeled in
			</p>
		</div>
	);
}
