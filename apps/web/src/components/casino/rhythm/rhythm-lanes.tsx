"use client";

import {
	RHYTHM_KEYS,
	type RhythmPress,
	rhythmScore,
} from "@hype/contracts/rhythm-rules";
import { useRef } from "react";

import { useReducedMotion } from "@/components/core/step-player/use-carousel";
import { useRhythmDelay } from "./rhythm-keep";
import { LANES } from "./rhythm-run";
import { type Playing, type Struck, useRoundClock } from "./use-round-clock";
import { scoreText } from "./words";
import "./rhythm.css";

const GRADE_WORDS = { good: "Good", missed: "Miss", perfect: "Perfect" };

function Grade({ struck }: { struck: Struck | null }) {
	return (
		<p aria-hidden="true" className="rhythm-grade">
			{struck ? (
				<span data-grade={struck.grade} key={struck.n}>
					{GRADE_WORDS[struck.grade]}
				</span>
			) : null}
		</p>
	);
}

/** The four lanes while a round runs. */
export function RhythmLanes({
	earlier,
	onEnd,
	onPress,
	playing,
}: {
	/** Presses from before the page was loaded again. */
	earlier: readonly RhythmPress[];
	onEnd: () => void;
	onPress: (press: RhythmPress) => void;
	playing: Playing;
}) {
	const notes = useRef<HTMLDivElement>(null);
	const time = useRef<HTMLDivElement>(null);
	const delay = useRhythmDelay();
	const still = useReducedMotion();
	const { count, press, struck, tally } = useRoundClock({
		delay,
		drawing: { notes, time },
		earlier,
		onEnd,
		onPress,
		playing,
		still,
	});
	const passed = tally.good + tally.missed + tally.perfect;
	return (
		<div className="rhythm-play">
			<div className="rhythm-hud">
				<div>
					<span>Score</span>
					<strong>{passed > 0 ? scoreText(rhythmScore(tally)) : "0%"}</strong>
				</div>
				<div>
					<span>In a row</span>
					<strong>{tally.streak}</strong>
				</div>
				<div className="rhythm-time">
					<div ref={time} />
				</div>
			</div>
			<div className="rhythm-lanes">
				<div aria-hidden="true" className="rhythm-notes" ref={notes}>
					{playing.song.notes.map(({ at, lane }) => (
						<span
							className="rhythm-note"
							data-lane={lane}
							key={`${at}-${lane}`}
						/>
					))}
				</div>
				{LANES.map(({ arrow, name }, lane) => (
					<button
						aria-label={`${name}: ${RHYTHM_KEYS[lane]} or ${arrow} arrow`}
						className="rhythm-lane"
						data-lane={lane}
						key={name}
						onClick={(event) => {
							// A pointer was taken when it went down; this is a key or a
							// screen reader on the button.
							if (event.detail === 0) {
								press(lane, event.timeStamp);
							}
						}}
						onContextMenu={(event) => event.preventDefault()}
						onPointerDown={(event) => {
							event.preventDefault();
							press(lane, event.timeStamp);
						}}
						type="button"
					>
						<span className="rhythm-pad">
							{struck?.lane === lane ? (
								<span
									className="rhythm-flash"
									data-grade={struck.grade}
									key={struck.n}
								/>
							) : null}
							<span className="rhythm-key">{RHYTHM_KEYS[lane]}</span>
						</span>
					</button>
				))}
				<Grade struck={struck} />
				{count === null ? null : (
					<p aria-hidden="true" className="rhythm-count" key={count}>
						{count}
					</p>
				)}
			</div>
		</div>
	);
}
