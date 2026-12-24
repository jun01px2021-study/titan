// Hats of the hat rack (hats-rack.tsx): what a job, a school or a uniform puts on a head.
import type { ReactNode } from "react";

import { SHADE, SHINE } from "./hats-tones";

export const TRADE_HAT_SHAPES: Record<string, ReactNode> = {
	bearskin: (
		<>
			<path
				d="M10.5 27C8.5 15 10 2 20 1.5C30 2 31.5 15 29.5 27Z"
				fill="var(--hat-a)"
			/>
			<path
				d="M14 6C15 4 17 3 19 3M12.5 12C13 10 14 9 15.5 8.5M24 5.5C25.5 6.5 26.5 8 27 10"
				fill="none"
				stroke={SHINE}
				strokeLinecap="round"
				strokeWidth="1.3"
			/>
			<path d="M29 9C33 9 34 13 31 16L29.5 15Z" fill="var(--hat-b)" />
			<path
				d="M10.5 27Q20 24.5 29.5 27L29.5 29Q20 26.5 10.5 29Z"
				fill={SHADE}
			/>
			<path
				d="M11 23Q20 30 29 23"
				fill="none"
				stroke="var(--hat-c)"
				strokeWidth="1.6"
			/>
		</>
	),
	"field-helmet": (
		<>
			<path d="M5 25C5 7.5 35 7.5 35 25Q20 22 5 25Z" fill="var(--hat-a)" />
			<circle cx="13" cy="15" fill="var(--hat-c)" r="2.6" />
			<ellipse cx="24" cy="12.5" fill="var(--hat-c)" rx="3.4" ry="2" />
			<circle cx="29" cy="19" fill="var(--hat-c)" r="2" />
			<ellipse cx="18.5" cy="20" fill="var(--hat-c)" rx="2.8" ry="1.6" />
			<path
				d="M10 12C12 9.5 15 8.5 18 8.3"
				fill="none"
				stroke={SHINE}
				strokeLinecap="round"
				strokeWidth="1.5"
			/>
			<path d="M3 25Q20 21 37 25L37 27.5Q20 23.8 3 27.5Z" fill="var(--hat-b)" />
		</>
	),
	"hard-hat": (
		<>
			<path d="M7 23C7 7.5 33 7.5 33 23Z" fill="var(--hat-a)" />
			<path d="M17.8 8.3L22.2 8.3L22.6 23L17.4 23Z" fill="var(--hat-c)" />
			<path
				d="M10.5 15C11.5 12 13.5 10.5 16 9.6"
				fill="none"
				stroke={SHINE}
				strokeLinecap="round"
				strokeWidth="1.6"
			/>
			<path
				d="M3 23L37 23Q38 26.5 34 26.5L6 26.5Q2 26.5 3 23Z"
				fill="var(--hat-a)"
			/>
			<path d="M5 25.2L35 25.2L34 26.5L6 26.5Z" fill={SHADE} />
		</>
	),
	"head-mirror": (
		<>
			<path
				d="M4.5 27Q20 14 35.5 27"
				fill="none"
				stroke="var(--hat-a)"
				strokeLinecap="round"
				strokeWidth="3.4"
			/>
			<circle cx="20" cy="14" fill="var(--hat-c)" r="7.2" />
			<circle cx="20" cy="14" fill="var(--hat-b)" r="6" />
			<path
				d="M16.4 11.6A4.4 4.4 0 0 1 20.2 9.6"
				fill="none"
				stroke="white"
				strokeLinecap="round"
				strokeOpacity="0.85"
				strokeWidth="1.4"
			/>
			<circle cx="20" cy="14" fill="var(--hat-c)" r="1.3" />
		</>
	),
	headphones: (
		<>
			<path
				d="M6.5 21C6.5 4 33.5 4 33.5 21"
				fill="none"
				stroke="var(--hat-a)"
				strokeLinecap="round"
				strokeWidth="3.2"
			/>
			<rect fill="var(--hat-b)" height="12" rx="3.5" width="8" x="2" y="16.5" />
			<rect
				fill="var(--hat-b)"
				height="12"
				rx="3.5"
				width="8"
				x="30"
				y="16.5"
			/>
			<rect
				fill="var(--hat-c)"
				height="8"
				rx="1.5"
				width="2.6"
				x="8.4"
				y="18.5"
			/>
			<rect
				fill="var(--hat-c)"
				height="8"
				rx="1.5"
				width="2.6"
				x="29"
				y="18.5"
			/>
			<path
				d="M3.6 19.5L3.6 23"
				stroke={SHINE}
				strokeLinecap="round"
				strokeWidth="1.4"
			/>
		</>
	),
	mortarboard: (
		<>
			<path d="M10 14.5L10 23Q20 27 30 23L30 14.5L20 18Z" fill="var(--hat-b)" />
			<path d="M1.5 12L20 5.5L38.5 12L20 18.5Z" fill="var(--hat-a)" />
			<path d="M20 5.5L38.5 12L20 7.5Z" fill={SHINE} />
			<path
				d="M20 12L33.5 13.5L33.5 21"
				fill="none"
				stroke="var(--hat-c)"
				strokeLinejoin="round"
				strokeWidth="1.1"
			/>
			<path d="M32.2 20.5L34.8 20.5L35.6 26L31.4 26Z" fill="var(--hat-c)" />
			<circle cx="20" cy="12" fill="var(--hat-c)" r="1.4" />
		</>
	),
	"pith-helmet": (
		<>
			<path d="M8.5 22C8.5 5.5 31.5 5.5 31.5 22Z" fill="var(--hat-a)" />
			<path
				d="M20 7L20 21.5M14 9Q12.5 15 13 21.5M26 9Q27.5 15 27 21.5"
				fill="none"
				stroke={SHADE}
				strokeWidth="0.9"
			/>
			<circle cx="20" cy="6.5" fill="var(--hat-b)" r="1.6" />
			<rect fill="var(--hat-b)" height="3" width="23" x="8.5" y="19" />
			<path
				d="M2 24Q20 18.5 38 24Q36.5 27.8 30 26.5Q20 24.4 10 26.5Q3.5 27.8 2 24Z"
				fill="var(--hat-a)"
			/>
			<path d="M10 26.5Q20 24.4 30 26.5Q20 25.3 10 26.5Z" fill={SHADE} />
		</>
	),
	stockpot: (
		<>
			<path
				d="M8 14.5L3 13.5Q1.5 15.5 3 17.5L8 17.5"
				fill="none"
				stroke="var(--hat-b)"
				strokeLinecap="round"
				strokeWidth="2.2"
			/>
			<path
				d="M32 14.5L37 13.5Q38.5 15.5 37 17.5L32 17.5"
				fill="none"
				stroke="var(--hat-b)"
				strokeLinecap="round"
				strokeWidth="2.2"
			/>
			<path d="M7.5 24L8.5 11Q20 8.5 31.5 11L32.5 24Z" fill="var(--hat-a)" />
			<path d="M8.5 11Q20 8.5 31.5 11Q20 13 8.5 11Z" fill={SHADE} />
			<path d="M11.5 12.5L14 12.2L13.6 23L11 23Z" fill={SHINE} />
			<path
				d="M8.3 15.5Q20 14 31.7 15.5"
				fill="none"
				stroke={SHADE}
				strokeWidth="0.9"
			/>
			<rect fill="var(--hat-b)" height="4" rx="2" width="30" x="5" y="22.5" />
		</>
	),
	toque: (
		<>
			<g fill="var(--hat-a)" stroke="var(--hat-c)" strokeWidth="0.8">
				<circle cx="12" cy="12" r="6" />
				<circle cx="28" cy="12" r="6" />
				<circle cx="20" cy="9" r="7.5" />
				<rect height="12" rx="1" width="18" x="11" y="14" />
			</g>
			<path d="M11.4 13.5L28.6 13.5L28.6 15.5L11.4 15.5Z" fill="var(--hat-a)" />
			<path
				d="M15 16.5L15 24.5M20 16.5L20 24.5M25 16.5L25 24.5"
				stroke="var(--hat-c)"
				strokeLinecap="round"
				strokeWidth="0.8"
			/>
		</>
	),
};
