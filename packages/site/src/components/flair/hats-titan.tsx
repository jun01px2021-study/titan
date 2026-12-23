// Titan birthday hats (@hype/contracts/flair-titan-birthday): one proper hat
// for each of Titan's birthdays (founded 10 November 2015), not a party cone
// like the players' birthday hats. Each carries Titan's sword (the real mark,
// components/site/logo.tsx, nothing redrawn) in Titan blue, gold, ink or
// white, on the TF2 team colours. Same box and rules as the other hats: a
// 40 x 30 view box on the avatar's top edge, colours from `--hat-a` to
// `--hat-d` (flair-titan-birthday.css), shade and shine from flair-hats.css.
// Moving parts are `.flair-part`, so lists pause them and reduced motion
// stills them.
import type { ReactNode } from "react";

import { MarkShapes } from "@/components/site/logo";
import { MARK_VIEW_BOX } from "@/lib/brand-mark";
import { OWN_SIZE } from "./art";

const SHADE = "var(--hat-shade)";
const SHINE = "var(--hat-shine)";
const WHITE = "oklch(0.98 0.01 220)";

/** Width over height of the mark's box (MARK_VIEW_BOX is 740 x 1008). */
const MARK_ASPECT = 740 / 1008;

/** Titan's sword, `tall` units high, centred on `cx`, its ring at `top`. */
function Sword({
	cx,
	fill,
	tall,
	top,
}: {
	cx: number;
	fill: string;
	tall: number;
	top: number;
}) {
	const wide = tall * MARK_ASPECT;
	return (
		<svg
			aria-hidden="true"
			className={OWN_SIZE}
			height={tall}
			style={{ color: fill }}
			viewBox={MARK_VIEW_BOX}
			width={wide}
			x={cx - wide / 2}
			y={top}
		>
			<MarkShapes tiny />
		</svg>
	);
}

/** Points of a four-point glint around (cx, cy). */
function glint(cx: number, cy: number, r: number): string {
	const w = r * 0.28;
	return `M${cx} ${cy - r}Q${cx + w} ${cy - w} ${cx + r} ${cy}Q${cx + w} ${cy + w} ${cx} ${cy + r}Q${cx - w} ${cy + w} ${cx - r} ${cy}Q${cx - w} ${cy - w} ${cx} ${cy - r}Z`;
}

/** A wide brim from x = left to x = 40 - left, its underside on y = 29.8. */
function Brim({ left }: { left: number }) {
	const right = 40 - left;
	return (
		<>
			<path
				d={`M${left} 26.6Q${left + 0.6} 24.6 ${left + 3.6} 25.3Q20 27.6 ${right - 3.6} 25.3Q${right - 0.6} 24.6 ${right} 26.6Q${right - 0.4} 29.8 20 29.8Q${left + 0.4} 29.8 ${left} 26.6Z`}
				fill="var(--hat-a)"
			/>
			<path
				d={`M${left + 1.2} 28.2Q20 30.8 ${right - 1.2} 28.2Q${right - 3.4} 29.8 20 29.8Q${left + 3.4} 29.8 ${left + 1.2} 28.2Z`}
				fill={SHADE}
			/>
		</>
	);
}

export const TITAN_HAT_SHAPES: Record<string, ReactNode> = {
	/* 2027 Founders' Topper: a Titan blue top hat, the sword in ink on the
	   front, an ink band with a bow in both team colours, two glints. */
	"titan-2027": (
		<>
			<path
				d="M10.6 25.8L9.6 5.2Q20 3.2 30.4 5.2L29.4 25.8Z"
				fill="var(--hat-a)"
			/>
			<path d="M25.4 4.5Q28.4 4.7 30.4 5.2L29.4 25.8L25.8 25.8Z" fill={SHADE} />
			<path d="M11.7 6.4L12.6 6.2L13.2 25.4L12.3 25.4Z" fill={SHINE} />
			<ellipse cx="20" cy="5.2" fill="var(--hat-a)" rx="10.4" ry="1.9" />
			<ellipse cx="20" cy="5.2" fill={SHINE} rx="10.4" ry="1.9" />
			<Sword cx={20} fill="var(--hat-b)" tall={12} top={6.8} />
			<path d="M10.3 19.6H29.7L29.4 25.8H10.6Z" fill="var(--hat-b)" />
			<path
				d="M26.2 22.6C24.2 19.9 22 20.4 22.4 22.6C22 24.8 24.2 25.3 26.2 22.6Z"
				fill="var(--hat-c)"
			/>
			<path
				d="M26.2 22.6C28.2 19.9 30.8 20.4 30.4 22.6C30.8 24.8 28.2 25.3 26.2 22.6Z"
				fill="var(--hat-d)"
			/>
			<circle cx="26.2" cy="22.6" fill="var(--hat-a)" r="1.1" />
			<Brim left={4.2} />
			<path
				className="flair-part flair-twinkle"
				d={glint(13.4, 9.6, 1.9)}
				fill={WHITE}
			/>
			<path
				className="flair-part flair-twinkle"
				d={glint(33.4, 12.4, 1.5)}
				fill="var(--hat-a)"
			/>
		</>
	),

	/* 2028 Sword Crown: a red crown on a gold band, gold tips that glint,
	   the sword in Titan blue on the front and Titan blue stones. */
	"titan-2028": (
		<>
			<path
				d="M6.6 28.8L5.4 8.4L12.8 15.6L20 3.6L27.2 15.6L34.6 8.4L33.4 28.8Z"
				fill="var(--hat-a)"
			/>
			<path d="M27.2 15.6L34.6 8.4L33.4 28.8L28.4 28.8Z" fill={SHADE} />
			<path d="M7.3 11.6L8.1 12.4L8.7 27.6L7.8 27.6Z" fill={SHINE} />
			<Sword cx={20} fill="var(--hat-c)" tall={12.8} top={9.2} />
			<rect
				fill="var(--hat-b)"
				height="5.8"
				rx="1.4"
				width="27.6"
				x="6.2"
				y="23"
			/>
			<path
				d="M6.2 26.6H33.8V27.4Q33.8 28.8 32.4 28.8H7.6Q6.2 28.8 6.2 27.4Z"
				fill={SHADE}
			/>
			<circle cx="11.2" cy="25.6" fill="var(--hat-c)" r="1.3" />
			<path d="M20 23.9L21.7 25.8L20 27.7L18.3 25.8Z" fill="var(--hat-c)" />
			<circle cx="28.8" cy="25.6" fill="var(--hat-c)" r="1.3" />
			<circle cx="5.4" cy="8.4" fill="var(--hat-b)" r="2" />
			<circle cx="20" cy="3.6" fill="var(--hat-b)" r="2.3" />
			<circle cx="34.6" cy="8.4" fill="var(--hat-b)" r="2" />
			<path
				className="flair-part flair-twinkle"
				d={glint(20.6, 2.9, 2.2)}
				fill={WHITE}
			/>
			<path
				className="flair-part flair-twinkle"
				d={glint(5.9, 7.8, 1.6)}
				fill={WHITE}
			/>
		</>
	),

	/* 2029 Pennant Bowler: a BLU bowler with a red band, the sword in white
	   and a Titan blue pennant on a gold pole that keeps waving. */
	"titan-2029": (
		<>
			<path
				d="M27.4 21.6L30.4 1"
				stroke="var(--hat-d)"
				strokeLinecap="round"
				strokeWidth="1.1"
			/>
			<g className="flair-part flair-titan-wave">
				<path d="M30.3 1.2L39.4 4L29.8 7Z" fill="var(--hat-c)" />
				<path d="M30.2 4.1L39.4 4L29.8 7Z" fill={SHADE} />
			</g>
			<circle cx="30.4" cy="1" fill="var(--hat-b)" r="1" />
			<path d="M8.6 25.4C8.6 10.4 31.4 10.4 31.4 25.4Z" fill="var(--hat-a)" />
			<path
				d="M23.4 14.6Q30.6 16.2 31.4 25.4L26.8 25.4Q26.6 18.6 23.4 14.6Z"
				fill={SHADE}
			/>
			<path
				d="M12.6 19.4Q13.2 16.8 15.8 16"
				fill="none"
				stroke={SHINE}
				strokeLinecap="round"
				strokeWidth="1.2"
			/>
			<Sword cx={20} fill={WHITE} tall={6.4} top={14.9} />
			<path d="M8.6 21.6H31.4V25.4H8.6Z" fill="var(--hat-b)" />
			<Brim left={3.6} />
		</>
	),

	/* 2030 Jubilee Fez: a red fez, the sword in gold, a Titan blue trim under
	   a gold line and a Titan blue tassel that swings (it hangs past the
	   avatar, so it is never ink: ink vanishes on a dark page). */
	"titan-2030": (
		<>
			<path
				d="M10.8 28.6L12.8 7.8Q20 6.4 27.2 7.8L29.2 28.6Z"
				fill="var(--hat-a)"
			/>
			<path d="M24.4 7.2Q26 7.4 27.2 7.8L29.2 28.6L25.6 28.6Z" fill={SHADE} />
			<path d="M13.9 9.2L14.7 9.2L13 27.8L12.1 27.8Z" fill={SHINE} />
			<ellipse cx="20" cy="7.8" fill="var(--hat-a)" rx="7.2" ry="1.7" />
			<ellipse cx="20" cy="7.8" fill={SHINE} rx="7.2" ry="1.7" />
			<Sword cx={20} fill="var(--hat-b)" tall={12.4} top={10.4} />
			<path
				d="M11.3 24.2H28.7"
				stroke="var(--hat-b)"
				strokeLinecap="round"
				strokeWidth="0.8"
			/>
			<path d="M11.1 25.3H28.9L29.2 28.6H10.8Z" fill="var(--hat-d)" />
			<path d="M11 27.2H29L29.2 28.6H10.8Z" fill={SHADE} />
			<g className="flair-part flair-titan-swing">
				<path
					d="M20 7.6Q25.6 6.2 28.2 9.4Q29.4 11 29.8 15.6"
					fill="none"
					stroke="var(--hat-d)"
					strokeLinecap="round"
					strokeWidth="0.9"
				/>
				<circle cx="29.8" cy="15.9" fill="var(--hat-d)" r="1.1" />
				<path d="M29.8 16.4L28 22.6Q29.8 23.6 31.6 22.6Z" fill="var(--hat-d)" />
			</g>
			<circle cx="20" cy="7.6" fill="var(--hat-c)" r="1.1" />
		</>
	),
};
