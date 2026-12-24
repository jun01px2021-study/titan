// Parts the level badge drawings share (level-badge.tsx): the metals, the
// stars and the 2026 colour strip.
import { TITAN_ACCENT_STOPS, titanAccentLine } from "@hype/ui/lib/titan-accent";

export const METAL_COLORS: [string, string, string][] = [
	// light, dark, shine
	["oklch(0.72 0.12 58)", "oklch(0.45 0.09 45)", "oklch(0.88 0.08 70)"],
	["oklch(0.88 0.01 250)", "oklch(0.58 0.02 250)", "oklch(0.98 0 0)"],
	["oklch(0.88 0.15 90)", "oklch(0.6 0.13 70)", "oklch(0.97 0.08 100)"],
	["oklch(0.9 0.04 195)", "oklch(0.6 0.06 215)", "oklch(0.98 0.03 190)"],
	["oklch(0.92 0.07 225)", "oklch(0.62 0.14 255)", "oklch(0.99 0.02 220)"],
];

/** The accent gradient (#1159) along the strip below, like `--titan-accent`. */
const SPECTRUM_LINE = titanAccentLine(-8, -6, 256, 62);

function star(cx: number, cy: number, r: number): string {
	const out: string[] = [];
	for (let i = 0; i < 10; i += 1) {
		const rr = i % 2 === 0 ? r : r * 0.45;
		const a = (Math.PI * i) / 5 - Math.PI / 2;
		out.push(
			`${i === 0 ? "M" : "L"}${(cx + rr * Math.cos(a)).toFixed(2)} ${(cy + rr * Math.sin(a)).toFixed(2)}`
		);
	}
	return `${out.join("")}Z`;
}

export function Stars({
	count,
	y,
	r,
	gap,
	fill,
}: {
	count: number;
	y: number;
	r: number;
	gap: number;
	fill: string;
}) {
	const left = 24 - ((count - 1) * gap) / 2;
	return (
		<path
			d={Array.from({ length: count }, (_, i) =>
				star(left + i * gap, y, r)
			).join("")}
			fill={fill}
		/>
	);
}

/** A strip of the accent colours, drifting slowly, clipped to `clip`. */
export function SpectrumStrip({ id, clip }: { id: string; clip: string }) {
	return (
		<>
			<defs>
				<linearGradient
					gradientUnits="userSpaceOnUse"
					id={`${id}-spec`}
					{...SPECTRUM_LINE}
				>
					{TITAN_ACCENT_STOPS.map((s) => (
						<stop key={s.at} offset={s.at} stopColor={s.color} />
					))}
				</linearGradient>
				<clipPath id={`${id}-clip`}>
					<path clipRule="evenodd" d={clip} fillRule="evenodd" />
				</clipPath>
			</defs>
			<g clipPath={`url(#${id}-clip)`}>
				<rect
					className="level-badge-drift"
					fill={`url(#${id}-spec)`}
					height={62}
					width={256}
					x={-8}
					y={-6}
				/>
			</g>
		</>
	);
}
