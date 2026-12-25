/**
 * A guild's banner on the share card's panel: the same flag as on its page
 * (components/guilds-hq/banner), in the guild's own colour. satori takes only
 * plain SVG elements inside an <svg>, so the drawing is put together here
 * from the banner's shapes instead of mounting the page's component.
 */
import {
	bannerPaints,
	bannerPattern,
	bannerTrim,
	CLOTH,
	GOLD,
	PATTERN_ART,
} from "@/components/guilds-hq/banner/banner-model";
import { EmblemArt } from "@/components/guilds-hq/banner/emblems";
import type { GuildFlag } from "@/components/guilds-hq/types";

import { PANEL_LEAN } from "./layout";
import { OG_SIZE } from "./theme";

const HEIGHT = 470;
/** The banner with its rod, on a grid of 64 by 94. */
const WIDTH = 320;

/** The second tone of the field: a shape, or a thick line. */
function patternPaint(shade: string, stroke: number | undefined) {
	return stroke
		? { fill: "none", stroke: shade, strokeWidth: stroke }
		: { fill: shade };
}

export function GuildFlagArt({
	flag,
	width,
}: {
	flag: GuildFlag;
	/** Width of the panel the banner hangs on. */
	width: number;
}) {
	const gold = bannerTrim(flag) === "gold";
	const paints = bannerPaints(flag.color);
	const pattern = PATTERN_ART[bannerPattern(flag)];
	return (
		<div
			style={{
				display: "flex",
				justifyContent: "center",
				left: PANEL_LEAN / 2,
				position: "absolute",
				top: (OG_SIZE.height - HEIGHT) / 2,
				width: width - PANEL_LEAN / 2,
			}}
		>
			<svg
				aria-hidden="true"
				height={HEIGHT}
				viewBox="0 0 64 94"
				width={WIDTH}
				xmlns="http://www.w3.org/2000/svg"
			>
				<defs>
					<clipPath id="cloth">
						<path d={CLOTH} />
					</clipPath>
					<linearGradient id="hang" x1="0" x2="0" y1="0" y2="1">
						<stop offset="0" stopColor="#000" stopOpacity="0" />
						<stop offset="1" stopColor="#000" stopOpacity="0.22" />
					</linearGradient>
				</defs>
				<g fill={gold ? GOLD : paints.deep}>
					<rect height="3.4" rx="1.7" width="60" x="2" y="2.3" />
					<circle cx="3.2" cy="4" r="3.2" />
					<circle cx="60.8" cy="4" r="3.2" />
				</g>
				<g transform="translate(4 6.5)">
					<g clipPath="url(#cloth)">
						<path d={CLOTH} fill={paints.field} />
						{pattern ? (
							<path
								d={pattern.d}
								{...patternPaint(paints.shade, pattern.stroke)}
							/>
						) : null}
						<path d={CLOTH} fill="url(#hang)" />
						{gold ? (
							<path
								d="M0 84L28 72L56 84"
								fill="none"
								stroke={GOLD}
								strokeWidth="5"
							/>
						) : null}
					</g>
					<path
						d={CLOTH}
						fill="none"
						opacity="0.55"
						stroke={paints.deep}
						strokeLinejoin="round"
						strokeWidth="1"
					/>
					<g transform="translate(9 12) scale(0.79)">
						{EmblemArt({ emblem: flag.emblem, outline: 1.3, paints })}
					</g>
				</g>
			</svg>
		</div>
	);
}
