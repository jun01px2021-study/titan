"use client";

import { partOf, shadeAt, sliceTitle } from "./jackpot-lib";
import type { JackpotParticipant } from "./types";
import "@/arcade.css";

const R = 42;
const C = 2 * Math.PI * R;
/** Radius of the marker arc outside the viewer's slice. */
const MARK_R = 49.2;

/**
 * Pot distribution donut (legacy Chart.js pie). Slices grow and slide as
 * deposits change. The draw itself is the strip in jackpot-draw.tsx.
 */
export function PotDonut({
	participants,
	viewerId,
	className = "size-40",
}: {
	participants: JackpotParticipant[];
	viewerId: string | null;
	className?: string;
}) {
	const sum = participants.reduce((total, p) => total + partOf(p), 0);
	let offset = 0;
	return (
		<svg
			aria-label="Pot distribution"
			className={className}
			role="img"
			viewBox="0 0 100 100"
		>
			<circle
				cx="50"
				cy="50"
				fill="none"
				r={R}
				stroke="var(--color-muted)"
				strokeWidth="12"
			/>
			<g>
				{sum > 0
					? participants.map((p, i) => {
							const len = (partOf(p) / sum) * C;
							const mine = viewerId !== null && p.player?.userId === viewerId;
							const el = (
								<g key={p.player?.userId ?? i}>
									<circle
										className="pot-slice"
										cx="50"
										cy="50"
										fill="none"
										r={R}
										stroke={shadeAt(i)}
										strokeWidth={12}
										style={{
											strokeDasharray: `${Math.max(len - 0.6, 0.1)} ${C}`,
											strokeDashoffset: -offset,
										}}
										transform="rotate(-90 50 50)"
									>
										<title>{sliceTitle(p)}</title>
									</circle>
									{mine ? (
										// The viewer's slice gets an outer marker arc, not another
										// colour (the monochrome primary equals SHADES[0]).
										<circle
											className="pot-slice"
											cx="50"
											cy="50"
											data-viewer-slice=""
											fill="none"
											r={MARK_R}
											stroke="var(--color-foreground)"
											strokeWidth={1.5}
											style={{
												strokeDasharray: `${Math.max(((len - 0.6) * MARK_R) / R, 0.1)} ${2 * Math.PI * MARK_R}`,
												strokeDashoffset: (-offset * MARK_R) / R,
											}}
											transform="rotate(-90 50 50)"
										/>
									) : null}
								</g>
							);
							offset += len;
							return el;
						})
					: null}
			</g>
		</svg>
	);
}
