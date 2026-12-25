// The Sleigh Pilot Cap (@hype/contracts/flair-sleigh): what a December in
// Smissmas Sleigh Run earns. One drawing for every year, with the year on its
// brass tag, so a new season needs no new art. Same box and rules as the other
// hats: a 40 x 30 view box on the avatar's top edge, colours from `--hat-a` to
// `--hat-d` (flair-sleigh.css), shade and shine from flair-hats.css. The nose
// light and the glint are `.flair-part`, so lists pause them and reduced
// motion stills them.
import { SLEIGH_HAT_YEARS } from "@hype/contracts/flair-sleigh";
import type { ReactNode } from "react";

const SHADE = "var(--hat-shade)";
const SHINE = "var(--hat-shine)";
const LENS = "oklch(0.8 0.09 220)";
const HORN = "oklch(0.72 0.07 70)";

/** One antler, its foot at (0, 0), leaning to the right. */
const ANTLER =
	"M0 0C1 -3 3.4 -4.4 4 -9M2.6 -4.6C5 -5 6.6 -6.4 7.4 -8.6M1.2 -2.4C-0.6 -4 -0.8 -5.6 -0.2 -7.4";

/** The cap of one December. */
function PilotCap({ year }: { year: number }) {
	return (
		<>
			<g
				fill="none"
				stroke={HORN}
				strokeLinecap="round"
				strokeLinejoin="round"
				strokeWidth="1.9"
			>
				<path d={ANTLER} transform="translate(28.4 11.4)" />
				<path d={ANTLER} transform="translate(11.6 11.4) scale(-1 1)" />
			</g>
			<path
				d="M5.4 29.6C4.6 14.8 10.6 7.4 20 7.4C29.4 7.4 35.4 14.8 34.6 29.6Z"
				fill="var(--hat-a)"
			/>
			<path
				d="M26 8.8C32.6 11.8 35.2 18.8 34.6 29.6H29.6C31 20.6 29.8 13.4 26 8.8Z"
				fill={SHADE}
			/>
			<path
				d="M20 7.6V15M9 17.4C9.8 13.4 12 10.8 14.8 9.6"
				fill="none"
				stroke={SHINE}
				strokeLinecap="round"
				strokeWidth="1"
			/>
			<path
				d="M5.2 17.4Q20 12.8 34.8 17.4V22.2Q20 17.4 5.2 22.2Z"
				fill="var(--hat-b)"
			/>
			<g fill={LENS} stroke="var(--hat-c)" strokeWidth="1.7">
				<path d="M8.6 17.6Q13 14.6 18.4 16.4Q18.8 22.6 13.2 22.8Q8.8 22.8 8.6 17.6Z" />
				<path d="M31.4 17.6Q27 14.6 21.6 16.4Q21.2 22.6 26.8 22.8Q31.2 22.8 31.4 17.6Z" />
			</g>
			<path
				className="flair-part flair-twinkle"
				d="M11 18.2L14.4 16.8M24.4 17.6L27.8 16.8"
				fill="none"
				stroke="oklch(0.98 0.01 220)"
				strokeLinecap="round"
				strokeWidth="1.1"
			/>
			<circle cx="20" cy="19.6" fill="var(--hat-d)" r="2.1" />
			<circle
				className="flair-part flair-sleigh-nose"
				cx="20"
				cy="19.6"
				fill="var(--hat-d)"
				opacity="0.45"
				r="4"
			/>
			<rect
				fill="var(--hat-c)"
				height="5.9"
				rx="1.2"
				width="14.4"
				x="12.8"
				y="23.8"
			/>
			<text
				fill="var(--hat-b)"
				fontFamily="var(--font-display), sans-serif"
				fontSize="4.7"
				fontWeight="800"
				textAnchor="middle"
				textLength="11.4"
				x="20"
				y="28.5"
			>
				{year}
			</text>
		</>
	);
}

export const SLEIGH_HAT_SHAPES: Record<string, ReactNode> = Object.fromEntries(
	SLEIGH_HAT_YEARS.map((year) => [
		`sleigh-${year}`,
		<PilotCap key={year} year={year} />,
	])
);
