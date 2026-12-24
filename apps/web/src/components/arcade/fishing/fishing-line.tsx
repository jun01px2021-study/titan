"use client";

/**
 * Rod, line and float. The float sits still, twitches at a nibble and goes
 * under at the bite. The page makes the nibbles up: they say nothing about
 * what is coming, or when.
 */
import { REEL, type ReelState } from "@hype/contracts/fishing-reel";
import { type CSSProperties, useEffect, useState } from "react";
import { FloatArt } from "./fishing-art";
import { lineShape } from "./fishing-text";
import type { Phase } from "./use-round";

const NIBBLE_MIN_MS = 900;
const NIBBLE_MORE_MS = 2200;

/** Counts up at every nibble while the float waits. */
function useNibbles(waiting: boolean): number {
	const [count, setCount] = useState(0);
	// biome-ignore lint/correctness/useExhaustiveDependencies: each nibble sets the time of the next one
	useEffect(() => {
		if (!waiting) {
			return;
		}
		const timer = window.setTimeout(
			() => setCount((n) => n + 1),
			NIBBLE_MIN_MS + Math.random() * NIBBLE_MORE_MS
		);
		return () => window.clearTimeout(timer);
	}, [count, waiting]);
	return count;
}

const STILL = { line: REEL.line, tension: REEL.tension };

export function FishingLine({
	fight,
	kind,
}: {
	fight: ReelState;
	kind: Phase["kind"];
}) {
	const waiting = kind === "waiting";
	const nibbles = useNibbles(waiting);
	const pulls = kind === "reeling" || kind === "landing";
	const out = waiting || kind === "bite" || kind === "striking" || pulls;
	const shape = lineShape(
		pulls ? fight : STILL,
		kind === "bite" || kind === "striking"
	);
	return (
		<div aria-hidden="true" className="op-line" data-kind={kind}>
			<svg preserveAspectRatio="none" viewBox="0 0 100 100">
				<title>The rod and the line</title>
				<path className="op-rod" d={shape.rod} />
				{out ? <path className="op-string" d={shape.line} /> : null}
			</svg>
			{out ? (
				<div
					className="op-float"
					data-run={pulls && fight.running ? "" : undefined}
					style={
						{
							"--size": shape.size,
							left: `${shape.float.x}%`,
							top: `${shape.float.y}%`,
						} as CSSProperties
					}
				>
					<span className="op-rings" key={`rings-${kind}`} />
					{pulls ? <span className="op-shadow" /> : null}
					<span className="op-float-cut">
						<span
							className="op-nibble"
							data-nibble={waiting && nibbles > 0 ? "" : undefined}
							key={nibbles}
						>
							<FloatArt />
						</span>
					</span>
					{kind === "bite" ? <span className="op-splash" /> : null}
				</div>
			) : null}
		</div>
	);
}
