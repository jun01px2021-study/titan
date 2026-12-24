// Collector badges (level-badge.tsx): the gem and the playing cards.
import { LevelNumber } from "./level-badge-number";
import { SpectrumStrip } from "./level-badge-parts";

/** Collector rank colours (light, dark), our own: stone to ruby. */
const COLLECTOR_COLORS: [string, string][] = [
	["oklch(0.74 0.02 80)", "oklch(0.48 0.02 70)"], // Rookie: stone
	["oklch(0.74 0.12 55)", "oklch(0.46 0.1 45)"], // Picker: copper
	["oklch(0.78 0.13 165)", "oklch(0.47 0.1 170)"], // Hoarder: jade
	["oklch(0.68 0.16 250)", "oklch(0.42 0.15 262)"], // Collector: sapphire
	["oklch(0.7 0.17 305)", "oklch(0.42 0.15 300)"], // Curator: amethyst
	["oklch(0.68 0.2 18)", "oklch(0.44 0.17 22)"], // Archivist: ruby
];

const GEM = "M24 2L42 12.5V35.5L24 50L6 35.5V12.5Z";
const GEM_TABLE = "M24 10.5L35 17V31.5L24 40L13 31.5V17Z";

/** Item collector: a cut gem in the rank's colour, the level on its table. */
export function CollectorGem({
	id,
	level,
	complete,
	showNumber,
}: {
	id: string;
	level: number;
	complete: boolean;
	showNumber: boolean;
}) {
	const [light, dark] =
		COLLECTOR_COLORS[collectorRankIndex(level)] ?? COLLECTOR_COLORS[0];
	return (
		<>
			<defs>
				<linearGradient id={`${id}-c`} x1="0" x2="1" y1="0" y2="1">
					<stop offset="0" stopColor={light} />
					<stop offset="1" stopColor={dark} />
				</linearGradient>
				<linearGradient id={`${id}-t`} x1="0" x2="0" y1="0" y2="1">
					<stop offset="0" stopColor="white" stopOpacity={0.35} />
					<stop offset="1" stopColor="white" stopOpacity={0.05} />
				</linearGradient>
			</defs>
			<path d={GEM} fill={`url(#${id}-c)`} />
			{complete ? <SpectrumStrip clip={`${GEM}${GEM_TABLE}`} id={id} /> : null}
			<path
				d="M24 2L24 10.5M42 12.5L35 17M42 35.5L35 31.5M24 50L24 40M6 35.5L13 31.5M6 12.5L13 17"
				stroke="white"
				strokeOpacity={0.35}
				strokeWidth={1}
			/>
			<path
				d={GEM_TABLE}
				fill={`url(#${id}-t)`}
				stroke="white"
				strokeOpacity={0.45}
			/>
			{showNumber ? (
				<LevelNumber level={level} outline={dark} y={30.5} />
			) : null}
		</>
	);
}

const PLAYING_CARD =
	"M15 4H33A4 4 0 0 1 37 8V40A4 4 0 0 1 33 44H15A4 4 0 0 1 11 40V8A4 4 0 0 1 15 4Z";
const PLAYING_CARD_INNER =
	"M16.5 7H31.5A2.5 2.5 0 0 1 34 9.5V38.5A2.5 2.5 0 0 1 31.5 41H16.5A2.5 2.5 0 0 1 14 38.5V9.5A2.5 2.5 0 0 1 16.5 7Z";

/** Card collector: a fanned hand of three cards, the level on the front. */
export function CollectorCards({
	id,
	level,
	complete,
	showNumber,
}: {
	id: string;
	level: number;
	complete: boolean;
	showNumber: boolean;
}) {
	const [light, dark] =
		COLLECTOR_COLORS[collectorRankIndex(level)] ?? COLLECTOR_COLORS[0];
	return (
		<>
			<defs>
				<linearGradient id={`${id}-f`} x1="0" x2="1" y1="0" y2="1">
					<stop offset="0" stopColor={light} />
					<stop offset="1" stopColor={dark} />
				</linearGradient>
			</defs>
			<path
				d={PLAYING_CARD}
				fill={dark}
				stroke="white"
				strokeOpacity={0.3}
				transform="rotate(-16 24 46)"
			/>
			<path
				d={PLAYING_CARD}
				fill={dark}
				opacity={0.85}
				stroke="white"
				strokeOpacity={0.3}
				transform="rotate(12 24 46)"
			/>
			<path d={PLAYING_CARD} fill={`url(#${id}-f)`} />
			{complete ? (
				<SpectrumStrip clip={`${PLAYING_CARD}${PLAYING_CARD_INNER}`} id={id} />
			) : (
				<path
					d={PLAYING_CARD_INNER}
					fill="none"
					stroke="white"
					strokeOpacity={0.4}
				/>
			)}
			<path d="M18 9.5L20 12L18 14.5L16 12Z" fill="white" opacity={0.7} />
			{showNumber ? (
				<LevelNumber level={level} outline={dark} y={29.5} />
			) : null}
		</>
	);
}

const collectorRankIndex = (level: number) =>
	Math.min(5, Math.floor(level / 5));
