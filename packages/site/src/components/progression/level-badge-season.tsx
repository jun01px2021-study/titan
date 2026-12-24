// Season badge (level-badge.tsx): a card in the season's colours.
import type { ReactNode } from "react";

import { type SeasonRim, seasonRank } from "./level-badge-model";
import { LevelNumber } from "./level-badge-number";
import { METAL_COLORS, SpectrumStrip, Stars } from "./level-badge-parts";

const RIM_COLORS: Record<Exclude<SeasonRim, "plain" | "spectrum">, string[]> = {
	bronze: METAL_COLORS[0] as string[],
	gold: METAL_COLORS[2] as string[],
	silver: METAL_COLORS[1] as string[],
};
const CARD =
	"M16 3H32A11 11 0 0 1 43 14V38A11 11 0 0 1 32 49H16A11 11 0 0 1 5 38V14A11 11 0 0 1 16 3Z";
const CARD_INNER =
	"M16.5 6.5H31.5A8 8 0 0 1 39.5 14.5V37.5A8 8 0 0 1 31.5 45.5H16.5A8 8 0 0 1 8.5 37.5V14.5A8 8 0 0 1 16.5 6.5Z";

export function SeasonCard({
	id,
	level,
	showNumber,
}: {
	id: string;
	level: number;
	showNumber: boolean;
}) {
	const { rim, stars } = seasonRank(level);
	let rimArt: ReactNode = (
		<path
			d={CARD_INNER}
			fill="none"
			stroke="white"
			strokeOpacity={0.3}
			strokeWidth={1.2}
		/>
	);
	if (rim === "spectrum") {
		rimArt = <SpectrumStrip clip={`${CARD}${CARD_INNER}`} id={id} />;
	} else if (rim !== "plain") {
		const [light, dark, shine] = RIM_COLORS[rim];
		rimArt = (
			<>
				<defs>
					<linearGradient id={`${id}-r`} x1="0" x2="1" y1="0" y2="1">
						<stop offset="0" stopColor={shine} />
						<stop offset=".5" stopColor={light} />
						<stop offset="1" stopColor={dark} />
					</linearGradient>
				</defs>
				<path
					clipRule="evenodd"
					d={`${CARD}${CARD_INNER}`}
					fill={`url(#${id}-r)`}
					fillRule="evenodd"
				/>
			</>
		);
	}
	return (
		<>
			<defs>
				<linearGradient id={`${id}-s`} x1="0" x2="0" y1="0" y2="1">
					<stop offset="0" style={{ stopColor: "var(--level-season-a)" }} />
					<stop offset="1" style={{ stopColor: "var(--level-season-b)" }} />
				</linearGradient>
			</defs>
			<path d={CARD} fill={`url(#${id}-s)`} />
			<path
				d="M9 14.5A8 8 0 0 1 17 6.5H31A8 8 0 0 1 39 14.5V19C30 15 18 15 9 19Z"
				fill="white"
				opacity={0.14}
			/>
			{rimArt}
			{showNumber ? (
				<LevelNumber
					level={level}
					outline="var(--level-season-b)"
					y={stars > 0 ? 29 : 31}
				/>
			) : null}
			{stars > 0 ? (
				<Stars
					count={stars}
					fill="oklch(0.95 0.08 95)"
					gap={5}
					r={2.3}
					y={showNumber ? 39.5 : 26}
				/>
			) : null}
		</>
	);
}
