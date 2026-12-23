// The pictures of the moments that came after the first ones (#755): Unusuals,
// kept weapons, Legends, trades, contracts, threads, loadouts and the
// workshop. Part of announcement-art.tsx and drawn like
// announcement-art-moments.tsx: flat shapes in the three inks of the theme.
import type { ReactNode } from "react";

import type { AnnouncementTheme } from "./announcement-kinds";

const A = "var(--art-1)";
const B = "var(--art-2)";
const C = "var(--art-3)";

const STAR =
	"0,-24 5.9,-8.1 22.8,-7.4 9.5,3.1 14.1,19.4 0,10 -14.1,19.4 -9.5,3.1 -22.8,-7.4 -5.9,-8.1";

const SPARKS = [
	{ scale: 0.7, x: 44, y: 54 },
	{ scale: 0.5, x: 172, y: 44 },
	{ scale: 0.4, x: 60, y: 20 },
	{ scale: 0.6, x: 150, y: 16 },
];
const LINES = [58, 82, 106];

export const SITE_ART = {
	contract: (
		<g>
			<path d="M52 22 H148 V148 H52 Z" fill={C} />
			<path d="M82 12 H118 V34 H82 Z" fill={B} />
			{LINES.map((y) => (
				<path d={`M88 ${y} H134`} key={y} stroke={B} strokeWidth="7" />
			))}
			<g
				className="ann-pop"
				fill="none"
				stroke={A}
				strokeLinecap="round"
				strokeLinejoin="round"
				strokeWidth="7"
			>
				{LINES.map((y) => (
					<path d={`M64 ${y} l6 6 l10 -13`} key={y} />
				))}
			</g>
		</g>
	),
	legend: (
		<g transform="translate(108 84)">
			<path
				d="M-54 -48 H54 V8 C54 40 26 58 0 68 C-26 58 -54 40 -54 8 Z"
				fill={B}
			/>
			<path
				d="M-40 -34 H40 V6 C40 30 20 44 0 52 C-20 44 -40 30 -40 6 Z"
				fill={A}
			/>
			<path
				d="M-10 -34 L6 -8 L-8 8 L10 28 L0 52"
				fill="none"
				stroke="var(--ann-bg)"
				strokeLinejoin="round"
				strokeWidth="6"
			/>
			<g className="ann-rise">
				<path
					d="M-34 -54 V-78 L-16 -64 L0 -82 L16 -64 L34 -78 V-54 Z"
					fill={C}
				/>
			</g>
		</g>
	),
	loadout: (
		<g>
			<path d="M48 64 H152 V146 H48 Z" fill={B} />
			<path d="M62 78 H138 V132 H62 Z" fill={A} />
			<path d="M92 98 H108 V112 H92 Z" fill={B} />
			<g className="ann-rise">
				<path
					d="M100 62 V18 M80 36 L100 16 L120 36"
					fill="none"
					stroke={C}
					strokeLinecap="round"
					strokeLinejoin="round"
					strokeWidth="10"
				/>
			</g>
		</g>
	),
	thread: (
		<g>
			<path d="M70 58 H172 V124 H150 V146 L126 124 H70 Z" fill={B} />
			<g className="ann-rise">
				<path d="M30 20 H138 V88 H74 L50 110 V88 H30 Z" fill={A} />
				<path d="M46 42 H122 M46 64 H100" stroke={C} strokeWidth="8" />
			</g>
		</g>
	),
	trade: (
		<g>
			<rect fill={A} height="52" width="52" x="30" y="54" />
			<rect fill={B} height="52" width="52" x="124" y="54" />
			<g
				className="ann-pop"
				fill="none"
				stroke={C}
				strokeLinecap="round"
				strokeLinejoin="round"
				strokeWidth="8"
			>
				<path d="M58 34 H146 M130 18 L148 34 L130 50" />
				<path d="M148 126 H60 M76 110 L58 126 L76 142" />
			</g>
		</g>
	),
	unusual: (
		<g>
			<path d="M58 118 C58 72 142 72 142 118 Z" fill={A} />
			<path d="M36 116 H164 V132 H36 Z" fill={B} />
			<g className="ann-flick">
				{SPARKS.map(({ scale, x, y }) => (
					<g key={x} transform={`translate(${x} ${y}) scale(${scale})`}>
						<polygon fill={C} points={STAR} />
					</g>
				))}
			</g>
			<circle cx="100" cy="46" fill="none" r="22" stroke={C} strokeWidth="6" />
		</g>
	),
	weapon: (
		<g transform="translate(104 84)">
			<g className="ann-tilt">
				<path d="M-8 -70 H8 V28 H-8 Z" fill={C} />
				<path d="M-34 24 H34 V38 H-34 Z" fill={A} />
				<path d="M-7 38 H7 V68 H-7 Z" fill={B} />
			</g>
			<path
				d="M-62 40 A74 74 0 0 1 -44 -48 M62 40 A74 74 0 0 0 44 -48"
				fill="none"
				stroke={B}
				strokeWidth="8"
			/>
		</g>
	),
	workshop: (
		<g transform="translate(104 82)">
			<circle fill={B} r="60" />
			<circle fill={A} r="46" />
			<g className="ann-pop">
				<path
					d="M-24 2 L-6 20 L26 -18"
					fill="none"
					stroke={C}
					strokeLinecap="round"
					strokeLinejoin="round"
					strokeWidth="13"
				/>
			</g>
		</g>
	),
} satisfies Partial<Record<AnnouncementTheme, ReactNode>>;
