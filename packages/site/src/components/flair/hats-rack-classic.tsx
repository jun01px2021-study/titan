// Hats of the hat rack (hats-rack.tsx): hats people wear every day.
import type { ReactNode } from "react";

import { SHADE, SHINE } from "./hats-tones";

export const CLASSIC_HAT_SHAPES: Record<string, ReactNode> = {
	beret: (
		<>
			<path
				d="M5 22.5C3.5 15 12 9.5 22 10C32 10.5 38 15 35.5 20.5C33.5 24 26 22.5 20 23.5C13 24.5 6.5 26 5 22.5Z"
				fill="var(--hat-a)"
			/>
			<path
				d="M9 14.5C13 11.5 18 11 22 11.3"
				fill="none"
				stroke={SHINE}
				strokeLinecap="round"
				strokeWidth="1.6"
			/>
			<path d="M9 23Q20 20 31 22.2L31 25.2Q20 23 9 26Z" fill="var(--hat-b)" />
			<path
				d="M22 10.2L23 6.8"
				stroke="var(--hat-b)"
				strokeLinecap="round"
				strokeWidth="1.8"
			/>
		</>
	),
	bowler: (
		<>
			<path d="M11 22C11 7.5 29 7.5 29 22Z" fill="var(--hat-a)" />
			<path
				d="M14.5 14C15 11.5 17 10 19.5 9.7"
				fill="none"
				stroke={SHINE}
				strokeLinecap="round"
				strokeWidth="1.6"
			/>
			<rect fill="var(--hat-b)" height="3.6" width="18" x="11" y="18.5" />
			<path
				d="M4.5 24Q20 19 35.5 24Q35.5 27.2 31.5 26.6Q20 24.2 8.5 26.6Q4.5 27.2 4.5 24Z"
				fill="var(--hat-a)"
			/>
			<path d="M8.5 26.6Q20 24.2 31.5 26.6Q20 25.4 8.5 26.6Z" fill={SHADE} />
		</>
	),
	bucket: (
		<>
			<path d="M10.5 21L12 10.5Q20 8 28 10.5L29.5 21Z" fill="var(--hat-a)" />
			<path
				d="M12 13.5Q20 11.5 28 13.5"
				fill="none"
				stroke="var(--hat-c)"
				strokeDasharray="1.4 1.2"
				strokeWidth="0.8"
			/>
			<path
				d="M5 26.5L9.5 20L30.5 20L35 26.5Q20 29 5 26.5Z"
				fill="var(--hat-b)"
			/>
			<path
				d="M7.5 25.3Q20 27.2 32.5 25.3"
				fill="none"
				stroke="var(--hat-c)"
				strokeDasharray="1.4 1.2"
				strokeWidth="0.8"
			/>
			<path d="M9.5 20L30.5 20L31.2 21.5L8.8 21.5Z" fill={SHADE} />
		</>
	),
	fedora: (
		<>
			<path
				d="M10.5 22L11.8 11Q15 8 20 10.6Q25 8 28.2 11L29.5 22Z"
				fill="var(--hat-a)"
			/>
			<path
				d="M20 10.6L20 17"
				stroke={SHADE}
				strokeLinecap="round"
				strokeWidth="1.4"
			/>
			<rect fill="var(--hat-b)" height="3.8" width="19" x="10.5" y="18" />
			<path d="M26.5 18.5L28.5 18.5L28 21.3L26 21.3Z" fill="var(--hat-c)" />
			<path
				d="M2 23.5Q20 18 38 23.5Q37.2 27 32 25.8Q20 23 8 25.8Q2.8 27 2 23.5Z"
				fill="var(--hat-a)"
			/>
			<path d="M8 25.8Q20 23 32 25.8Q20 24.4 8 25.8Z" fill={SHADE} />
		</>
	),
	fez: (
		<>
			<path d="M12 25L14 7L26 7L28 25Z" fill="var(--hat-a)" />
			<path d="M14 7L16 7L14.4 25L12 25Z" fill={SHINE} />
			<ellipse cx="20" cy="7" fill="var(--hat-b)" rx="6" ry="1.6" />
			<path
				d="M20 7C24 7.5 27 10 28.2 14.5"
				fill="none"
				stroke="var(--hat-c)"
				strokeLinecap="round"
				strokeWidth="1.3"
			/>
			<path d="M27.2 14L30.4 21.5L26.6 21.8Z" fill="var(--hat-c)" />
			<path d="M12 22.5L28 22.5L28 25L12 25Z" fill={SHADE} />
		</>
	),
	sombrero: (
		<>
			<path
				d="M0.5 23.2Q20 14 39.5 23.2Q38.5 27.8 20 27.2Q1.5 27.8 0.5 23.2Z"
				fill="var(--hat-a)"
			/>
			<path d="M13 21Q12.5 6 20 4.5Q27.5 6 27 21Z" fill="var(--hat-a)" />
			<path d="M13 21Q20 18.5 27 21Q20 20.2 13 21Z" fill={SHADE} />
			<rect fill="var(--hat-b)" height="3.4" width="13.6" x="13.2" y="16" />
			<path
				d="M13.6 17.7L15.3 16.3L17 17.7L18.7 16.3L20.4 17.7L22.1 16.3L23.8 17.7L25.5 16.3"
				fill="none"
				stroke="var(--hat-c)"
				strokeWidth="0.9"
			/>
			<path
				d="M3 23.6Q20 16.5 37 23.6"
				fill="none"
				stroke="var(--hat-b)"
				strokeDasharray="1.6 1.4"
				strokeWidth="1"
			/>
		</>
	),
	"top-hat": (
		<>
			<path d="M12 22L13 2.2L27 2.2L28 22Z" fill="var(--hat-a)" />
			<ellipse cx="20" cy="2.4" fill={SHINE} rx="7" ry="1" />
			<path d="M14.6 3L16.4 3L15.8 16.5L14 16.5Z" fill={SHINE} />
			<rect fill="var(--hat-b)" height="4" width="15.4" x="12.3" y="16.5" />
			<path
				d="M5 23.5Q20 20 35 23.5Q34 26.6 30 25.6Q20 23.6 10 25.6Q6 26.6 5 23.5Z"
				fill="var(--hat-a)"
			/>
			<path d="M10 25.6Q20 23.6 30 25.6Q20 24.6 10 25.6Z" fill={SHADE} />
		</>
	),
	ushanka: (
		<>
			<path
				d="M4 14Q2 23 4.5 30Q8 31.5 11 29.5Q9.5 22 11 15Z"
				fill="var(--hat-b)"
			/>
			<path
				d="M36 14Q38 23 35.5 30Q32 31.5 29 29.5Q30.5 22 29 15Z"
				fill="var(--hat-b)"
			/>
			<path
				d="M5 19C4 9 11 3.5 20 3.5C29 3.5 36 9 35 19Z"
				fill="var(--hat-a)"
			/>
			<path
				d="M20 4L20 13"
				stroke={SHADE}
				strokeLinecap="round"
				strokeWidth="1"
			/>
			<path
				d="M10 9C12 6.5 15 5.3 18 5"
				fill="none"
				stroke={SHINE}
				strokeLinecap="round"
				strokeWidth="1.5"
			/>
			<path
				d="M5 15Q4.5 12.5 8 12Q20 10 32 12Q35.5 12.5 35 15L35 22Q35 24.5 31.5 24Q20 22 8.5 24Q5 24.5 5 22Z"
				fill="var(--hat-c)"
			/>
			<path
				d="M8 15.5Q20 13 32 15.5M8 19.5Q20 17 32 19.5"
				fill="none"
				stroke={SHADE}
				strokeDasharray="1.2 1.8"
				strokeLinecap="round"
				strokeWidth="1"
			/>
			<path d="M8.5 24Q20 22 31.5 24Q20 23.4 8.5 24Z" fill={SHADE} />
		</>
	),
};
