// Career badges (level-badge.tsx): the grade shield and the prestige medal.
import { type CareerRank, tierNumeral } from "./level-badge-model";
import { LevelNumber } from "./level-badge-number";
import { METAL_COLORS, SpectrumStrip, Stars } from "./level-badge-parts";

/** Light and dark stop of each grade (our palette, not the game's). */
const GRADE_COLORS: [string, string][] = [
	["oklch(0.7 0.04 250)", "oklch(0.44 0.05 255)"], // Civilian: slate
	["oklch(0.76 0.11 192)", "oklch(0.47 0.09 205)"], // Freelance: teal
	["oklch(0.68 0.16 252)", "oklch(0.42 0.16 262)"], // Mercenary: blue
	["oklch(0.66 0.2 296)", "oklch(0.4 0.18 292)"], // Commando: violet
	["oklch(0.68 0.23 340)", "oklch(0.42 0.18 345)"], // Assassin: magenta
	["oklch(0.74 0.19 48)", "oklch(0.5 0.19 30)"], // Elite: ember
];

const SHIELD =
	"M24 2L44 10.5V27C44 38.5 35.5 45.5 24 50C12.5 45.5 4 38.5 4 27V10.5Z";
const FEATHER = "M0 0C-6-1-11-5-13-11C-8-9-3-5 0 0Z";
const CROWN = "M16 3L18-4L21.5 1L24-5L26.5 1L30-4L32 3Z";
const RIBBON = "M8 41H40L37.5 45.5L40 50H8L10.5 45.5Z";
const TAILS =
	"M14 40L9 55L14.5 52L18 56L22 43ZM34 40L39 55L33.5 52L30 56L26 43Z";

/** Wing feathers, one per pair of tiers past I, fanning upward (odd: dark). */
const FEATHER_ANGLES = [-9, 8, 25, 42];

/** A starburst of `points` points around (24, 26). */
function rosette(points: number, outer: number, inner: number): string {
	const out: string[] = [];
	for (let i = 0; i < points * 2; i += 1) {
		const r = i % 2 === 0 ? outer : inner;
		const a = (Math.PI * i) / points - Math.PI / 2;
		out.push(
			`${i === 0 ? "M" : "L"}${(24 + r * Math.cos(a)).toFixed(2)} ${(26 + r * Math.sin(a)).toFixed(2)}`
		);
	}
	return `${out.join("")}Z`;
}
const ROSETTE = rosette(16, 25, 21.5);

export function CareerShield({
	id,
	level,
	rank,
	showNumber,
}: {
	id: string;
	level: number;
	rank: Extract<CareerRank, { kind: "grade" }>;
	showNumber: boolean;
}) {
	const [light, dark] = GRADE_COLORS[rank.grade] ?? GRADE_COLORS[0];
	const wings = Math.ceil((rank.tier - 1) / 2);
	const feathers = FEATHER_ANGLES.slice(0, wings).map((angle) => (
		<path
			d={FEATHER}
			fill={angle % 2 === 0 ? light : dark}
			key={angle}
			transform={`translate(6 30) rotate(${angle})`}
		/>
	));
	return (
		<>
			<defs>
				<linearGradient id={`${id}-g`} x1="0" x2="0" y1="0" y2="1">
					<stop offset="0" stopColor={light} />
					<stop offset="1" stopColor={dark} />
				</linearGradient>
			</defs>
			{wings > 0 ? (
				<>
					<g>{feathers}</g>
					<g transform="translate(48 0) scale(-1 1)">{feathers}</g>
				</>
			) : null}
			<path d={SHIELD} fill={`url(#${id}-g)`} />
			<path
				d={SHIELD}
				fill="none"
				stroke="white"
				strokeOpacity={0.35}
				strokeWidth={1.4}
				transform="translate(24 27) scale(.82) translate(-24 -27)"
			/>
			<path
				d="M8 12.5L24 5.5L40 12.5V18C31 14 17 14 8 18Z"
				fill="white"
				opacity={0.16}
			/>
			{rank.tier === 8 ? (
				<path
					d={CROWN}
					fill="oklch(0.88 0.15 90)"
					stroke={dark}
					strokeWidth={0.8}
				/>
			) : null}
			{showNumber ? (
				<LevelNumber level={level} outline={dark} y={30.5} />
			) : null}
			{rank.tier >= 2 && showNumber ? (
				<>
					<path d={RIBBON} fill={dark} stroke={light} strokeWidth={0.8} />
					<text
						fill="white"
						fontFamily="var(--font-display), system-ui, sans-serif"
						fontSize={6.6}
						fontWeight={800}
						letterSpacing={0.6}
						textAnchor="middle"
						x={24}
						y={48}
					>
						{tierNumeral(rank.tier)}
					</text>
				</>
			) : null}
		</>
	);
}

export function PrestigeMedal({
	id,
	level,
	rank,
	showNumber,
}: {
	id: string;
	level: number;
	rank: Extract<CareerRank, { kind: "prestige" }>;
	showNumber: boolean;
}) {
	const [light, dark, shine] = METAL_COLORS[rank.metal] ?? METAL_COLORS[0];
	const diamond = rank.metal === 4;
	return (
		<>
			<defs>
				<linearGradient id={`${id}-m`} x1="0" x2="1" y1="0" y2="1">
					<stop offset="0" stopColor={shine} />
					<stop offset=".45" stopColor={light} />
					<stop offset="1" stopColor={dark} />
				</linearGradient>
				<radialGradient cx=".5" cy=".35" id={`${id}-d`} r=".75">
					<stop offset="0" stopColor={light} />
					<stop offset="1" stopColor={dark} />
				</radialGradient>
			</defs>
			<path d={TAILS} fill={dark} />
			<path d={ROSETTE} fill={`url(#${id}-m)`} />
			{rank.top ? (
				<SpectrumStrip clip={`${ROSETTE}M24 9A17 17 0 1 0 24.01 9Z`} id={id} />
			) : null}
			<circle cx={24} cy={26} fill={`url(#${id}-d)`} r={17} />
			<circle
				cx={24}
				cy={26}
				fill="none"
				r={15}
				stroke="white"
				strokeOpacity={0.4}
				strokeWidth={1}
			/>
			{diamond ? (
				<path
					d="M13 22L24 12L35 22L24 41ZM13 22H35M19 22L24 12L29 22L24 41Z"
					fill="none"
					stroke="white"
					strokeOpacity={0.28}
					strokeWidth={0.7}
				/>
			) : null}
			<Stars
				count={rank.stars}
				fill={diamond ? "white" : shine}
				gap={5.4}
				r={2.6}
				y={showNumber ? 16.5 : 26}
			/>
			{showNumber ? <LevelNumber level={level} outline={dark} y={35} /> : null}
		</>
	);
}
