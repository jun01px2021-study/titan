// Hats of the hat rack (hats-rack.tsx): dressing up.
import type { ReactNode } from "react";

import { SHADE, SHINE } from "./hats-tones";

export const COSTUME_HAT_SHAPES: Record<string, ReactNode> = {
	antlers: (
		<>
			<g
				fill="none"
				stroke="var(--hat-a)"
				strokeLinecap="round"
				strokeLinejoin="round"
				strokeWidth="2.6"
			>
				<path d="M13 21L9.5 9.5L11 3M10.6 13L5 9.5L3.5 5M10 11.2L14.5 6.5" />
				<path d="M27 21L30.5 9.5L29 3M29.4 13L35 9.5L36.5 5M30 11.2L25.5 6.5" />
			</g>
			<path
				d="M5 27Q20 15 35 27"
				fill="none"
				stroke="var(--hat-b)"
				strokeLinecap="round"
				strokeWidth="3.4"
			/>
			<circle cx="9.5" cy="23" fill="var(--hat-c)" r="2.2" />
			<circle cx="30.5" cy="23" fill="var(--hat-c)" r="2.2" />
		</>
	),
	"cat-ears": (
		<>
			<path d="M7 25L8.5 6L19 18Z" fill="var(--hat-a)" />
			<path d="M33 25L31.5 6L21 18Z" fill="var(--hat-a)" />
			<path d="M9.5 20L10.4 10.5L16 17.5Z" fill="var(--hat-b)" />
			<path d="M30.5 20L29.6 10.5L24 17.5Z" fill="var(--hat-b)" />
			<path
				d="M5 27Q20 16 35 27"
				fill="none"
				stroke="var(--hat-c)"
				strokeLinecap="round"
				strokeWidth="3"
			/>
		</>
	),
	cone: (
		<>
			<path d="M13 25L18 2.5L22 2.5L27 25Z" fill="var(--hat-a)" />
			<path d="M16.4 10L23.6 10L24.3 13L15.7 13Z" fill="var(--hat-c)" />
			<path d="M14.7 17.5L25.3 17.5L26 20.5L14 20.5Z" fill="var(--hat-c)" />
			<path d="M18 2.5L19.2 2.5L14.8 25L13 25Z" fill={SHINE} />
			<rect fill="var(--hat-b)" height="4" rx="1.2" width="26" x="7" y="24" />
		</>
	),
	"foil-hat": (
		<>
			<path
				d="M8 26L12 15.5L10 12L16 9.5L19 2L22.5 8.5L28.5 9.5L27.5 13.5L32 18.5L31.5 26Z"
				fill="var(--hat-a)"
			/>
			<path d="M16 9.5L19 2L20 12Z" fill={SHINE} />
			<path d="M10 12L16 9.5L20 12L12 15.5Z" fill="var(--hat-b)" />
			<path d="M22.5 8.5L28.5 9.5L27.5 13.5L20 12Z" fill={SHADE} />
			<path d="M27.5 13.5L32 18.5L31.5 26L24 19Z" fill="var(--hat-b)" />
			<path d="M12 15.5L20 12L24 19L15 22Z" fill={SHINE} />
			<path d="M8 26L15 22L24 19L31.5 26Z" fill={SHADE} />
		</>
	),
	"horned-helm": (
		<>
			<path
				d="M9.5 15C3.5 13.5 1 8 2.8 1.8C4.8 7.2 8.5 9.2 12.5 9.8Z"
				fill="var(--hat-c)"
			/>
			<path
				d="M30.5 15C36.5 13.5 39 8 37.2 1.8C35.2 7.2 31.5 9.2 27.5 9.8Z"
				fill="var(--hat-c)"
			/>
			<path d="M8 24C8 8.5 32 8.5 32 24Z" fill="var(--hat-a)" />
			<path d="M18.3 8.5L21.7 8.5L22 24L18 24Z" fill="var(--hat-b)" />
			<path
				d="M11 16C12 13 14 11.2 16.5 10.5"
				fill="none"
				stroke={SHINE}
				strokeLinecap="round"
				strokeWidth="1.6"
			/>
			<rect fill="var(--hat-b)" height="4" rx="1" width="26" x="7" y="21.5" />
			<circle cx="11" cy="23.5" fill={SHADE} r="0.9" />
			<circle cx="20" cy="23.5" fill={SHADE} r="0.9" />
			<circle cx="29" cy="23.5" fill={SHADE} r="0.9" />
		</>
	),
	propeller: (
		<>
			<path d="M7 26C7 10.5 33 10.5 33 26Z" fill="var(--hat-a)" />
			<path d="M20 13.3C14.5 13.3 11 18 10.5 26L20 26Z" fill="var(--hat-b)" />
			<path d="M20 13.3C25.5 13.3 29 18 29.5 26L20 26Z" fill="var(--hat-b)" />
			<path d="M20 13.3C17 13.3 15.6 18 15.4 26L20 26Z" fill="var(--hat-a)" />
			<path d="M20 13.3C23 13.3 24.4 18 24.6 26L20 26Z" fill="var(--hat-a)" />
			<rect fill="var(--hat-c)" height="7" width="1.4" x="19.3" y="6.5" />
			<g className="flair-part flair-prop">
				<ellipse cx="13.5" cy="6" fill="var(--hat-c)" rx="6.5" ry="1.7" />
				<ellipse cx="26.5" cy="6" fill="var(--hat-c)" rx="6.5" ry="1.7" />
			</g>
			<circle cx="20" cy="6" fill="var(--hat-b)" r="1.6" />
			<path d="M7 24.5L33 24.5L33 26L7 26Z" fill={SHADE} />
		</>
	),
	tricorne: (
		<>
			<path d="M9 20C9 9.5 31 9.5 31 20Z" fill="var(--hat-a)" />
			<path
				d="M1.5 18.5Q5.5 8.5 14.5 12L12.5 21ZM38.5 18.5Q34.5 8.5 25.5 12L27.5 21Z"
				fill="var(--hat-a)"
			/>
			<path
				d="M1.5 18.5Q10 25 20 21.5Q30 25 38.5 18.5Q34 26.5 20 26.5Q6 26.5 1.5 18.5Z"
				fill="var(--hat-a)"
			/>
			<path
				d="M1.5 18.5Q10 25 20 21.5Q30 25 38.5 18.5M1.5 18.5Q5.5 8.5 14.5 12M38.5 18.5Q34.5 8.5 25.5 12"
				fill="none"
				stroke="var(--hat-b)"
				strokeLinecap="round"
				strokeWidth="1.3"
			/>
			<circle cx="20" cy="21.5" fill="var(--hat-c)" r="1.8" />
			<path d="M6 23Q20 28 34 23Q20 26.5 6 23Z" fill={SHADE} />
		</>
	),
	witch: (
		<>
			<path
				d="M9 25Q13 17 15.5 11Q18 4 10 1.5Q22 1 23.5 9Q25 17 31 25Z"
				fill="var(--hat-a)"
			/>
			<path d="M11.4 21.6L28.6 21.6L30 23.5L10 23.5Z" fill="var(--hat-b)" />
			<rect
				fill="none"
				height="3.4"
				stroke="var(--hat-c)"
				strokeWidth="1.1"
				width="4"
				x="18"
				y="20.9"
			/>
			<path
				d="M2.5 25.5Q20 21 37.5 25.5Q20 29.8 2.5 25.5Z"
				fill="var(--hat-a)"
			/>
			<path d="M8 26.4Q20 24.6 32 26.4Q20 28.2 8 26.4Z" fill={SHADE} />
		</>
	),
	wizard: (
		<>
			<path
				d="M8 26Q13.5 16 16.5 9.5Q19 4 27 1.5Q22.5 6 23 12Q24.5 19 32 26Z"
				fill="var(--hat-a)"
			/>
			<path
				className="flair-part flair-twinkle"
				d="M17 15.5L17.8 17.4L19.8 17.6L18.3 18.9L18.8 20.9L17 19.8L15.2 20.9L15.7 18.9L14.2 17.6L16.2 17.4Z"
				fill="var(--hat-c)"
			/>
			<circle
				className="flair-part flair-twinkle"
				cx="21.5"
				cy="9.5"
				fill="var(--hat-c)"
				r="1"
			/>
			<circle cx="23.5" cy="20" fill="var(--hat-c)" r="0.9" />
			<path d="M3 26Q20 20.8 37 26Q20 30.2 3 26Z" fill="var(--hat-b)" />
		</>
	),
};
