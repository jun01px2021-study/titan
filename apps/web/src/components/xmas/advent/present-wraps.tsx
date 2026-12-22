// The wrapping papers of the advent presents and the gradients every present
// shares. Each SVG that draws presents puts one <PresentDefs prefix> in its
// <defs>; a present points at them with `wrapFill(prefix, index)`. The papers
// are painted in Titan's Smissmas palette: team red and blue, pine green,
// gold, cream and kraft, each with its own print and ribbon.

export interface Wrap {
	/** The print's colour on the paper. */
	ink: string;
	paper: string;
	print:
		| "dots"
		| "stripes"
		| "stars"
		| "checks"
		| "holly"
		| "zigzag"
		| "twine"
		| "plain";
	ribbon: string;
	ribbonDark: string;
}

export const WRAPS: readonly Wrap[] = [
	{
		ink: "#7383cf",
		paper: "#4c5aa6",
		print: "dots",
		ribbon: "#d9442f",
		ribbonDark: "#9e2a1d",
	},
	{
		ink: "#d6604b",
		paper: "#b0382c",
		print: "stripes",
		ribbon: "#f2cf6b",
		ribbonDark: "#b98d2c",
	},
	{
		ink: "#4aa277",
		paper: "#22704e",
		print: "stars",
		ribbon: "#d43d30",
		ribbonDark: "#962518",
	},
	{
		ink: "#bf8524",
		paper: "#dcaa45",
		print: "checks",
		ribbon: "#7c2432",
		ribbonDark: "#4f1520",
	},
	{
		ink: "#c2392f",
		paper: "#f1e6cc",
		print: "holly",
		ribbon: "#2a7d55",
		ribbonDark: "#1a5339",
	},
	{
		ink: "#53aeb1",
		paper: "#2c7a82",
		print: "zigzag",
		ribbon: "#f0c552",
		ribbonDark: "#b58a1f",
	},
	{
		ink: "#8e6435",
		paper: "#bd8d57",
		print: "twine",
		ribbon: "#c0392e",
		ribbonDark: "#84231a",
	},
	{
		ink: "#9a62a0",
		paper: "#6c3a72",
		print: "dots",
		ribbon: "#f2cf6b",
		ribbonDark: "#b98d2c",
	},
	{
		ink: "#e1e8f6",
		paper: "#5b84a8",
		print: "stars",
		ribbon: "#f4efe2",
		ribbonDark: "#b8b0a0",
	},
	{
		ink: "#2f5f45",
		paper: "#c9473a",
		print: "plain",
		ribbon: "#2a7d55",
		ribbonDark: "#1a5339",
	},
];

/** The paint for one face of a present in wrap `index`. */
export const wrapFill = (
	prefix: string,
	index: number,
	face: "front" | "side" = "front"
) =>
	`url(#${prefix}-wrap-${index % WRAPS.length}${face === "side" ? "-side" : ""})`;

/**
 * Diagonal stripes 12 units apart, drawn past the tile on every side: all
 * four that cross it, so they run on without a gap from tile to tile.
 */
export const STRIPES = "M-20 26 L8 -2 M-8 26 L20 -2 M4 26 L32 -2 M16 26 L44 -2";

/** One tile of a print, 24 units square, with its own ground. */
function Print({ wrap }: { wrap: Wrap }) {
	const { ink, paper } = wrap;
	switch (wrap.print) {
		case "dots":
			return (
				<>
					<rect fill={paper} height="24" width="24" />
					<circle cx="6" cy="6" fill={ink} r="3.2" />
					<circle cx="18" cy="18" fill={ink} r="3.2" />
					<circle cx="18" cy="5" fill={ink} opacity="0.55" r="1.6" />
				</>
			);
		case "stripes":
			return (
				<>
					<rect fill={paper} height="24" width="24" />
					<path d={STRIPES} stroke={ink} strokeWidth="5" />
				</>
			);
		case "stars":
			return (
				<>
					<rect fill={paper} height="24" width="24" />
					<path
						d="M6 2 V10 M2 6 H10 M3.2 3.2 L8.8 8.8 M8.8 3.2 L3.2 8.8 M18 14 V22 M14 18 H22 M15.2 15.2 L20.8 20.8 M20.8 15.2 L15.2 20.8"
						stroke={ink}
						strokeLinecap="round"
						strokeWidth="1.3"
					/>
				</>
			);
		case "checks":
			return (
				<>
					<rect fill={paper} height="24" width="24" />
					<rect fill={ink} height="24" opacity="0.55" width="8" x="8" />
					<rect fill={ink} height="8" opacity="0.55" width="24" y="8" />
				</>
			);
		case "holly":
			return (
				<>
					<rect fill={paper} height="24" width="24" />
					<path d="M3 9 C5 5 9 5 10 8 C7 8 5 10 3 9 Z" fill="#2a7d55" />
					<path
						d="M15 21 C17 17 21 17 22 20 C19 20 17 22 15 21 Z"
						fill="#2a7d55"
					/>
					<circle cx="10.5" cy="9.5" fill={ink} r="1.8" />
					<circle cx="13.8" cy="20.6" fill={ink} r="1.8" />
				</>
			);
		case "zigzag":
			return (
				<>
					<rect fill={paper} height="24" width="24" />
					<path
						d="M0 8 L6 3 L12 8 L18 3 L24 8 M0 20 L6 15 L12 20 L18 15 L24 20"
						fill="none"
						stroke={ink}
						strokeWidth="2.4"
					/>
				</>
			);
		case "twine":
			return (
				<>
					<rect fill={paper} height="24" width="24" />
					<path
						d="M3 5 l4 1 M15 13 l4 -1 M8 20 l3 -1 M18 4 l2 2 M5 14 l2 -1"
						stroke={ink}
						strokeLinecap="round"
						strokeWidth="1.4"
					/>
				</>
			);
		default:
			return <rect fill={paper} height="24" width="24" />;
	}
}

/**
 * The papers (a straight tile for the front and lid, one sheared up the side
 * face so the print follows it), the light across a front face, the warm
 * light inside an open box and the halo of today's present.
 */
export function PresentDefs({ prefix }: { prefix: string }) {
	return (
		<>
			{WRAPS.map((wrap, i) => (
				<g key={`${wrap.paper}${wrap.print}`}>
					<pattern
						height="24"
						id={`${prefix}-wrap-${i}`}
						patternUnits="userSpaceOnUse"
						width="24"
					>
						<Print wrap={wrap} />
					</pattern>
					<pattern
						height="24"
						id={`${prefix}-wrap-${i}-side`}
						patternTransform="skewY(-34)"
						patternUnits="userSpaceOnUse"
						width="24"
					>
						<Print wrap={wrap} />
					</pattern>
				</g>
			))}
			<linearGradient
				id={`${prefix}-front-light`}
				x1="0"
				x2="0.35"
				y1="0"
				y2="1"
			>
				<stop offset="0" stopColor="#fff" stopOpacity="0.16" />
				<stop offset="0.55" stopColor="#fff" stopOpacity="0" />
				<stop offset="1" stopColor="#120a10" stopOpacity="0.28" />
			</linearGradient>
			<linearGradient id={`${prefix}-inner`} x1="0" x2="0" y1="1" y2="0">
				<stop offset="0" stopColor="#ffe7a8" stopOpacity="0.95" />
				<stop offset="0.6" stopColor="#f0a53a" stopOpacity="0.55" />
				<stop offset="1" stopColor="#6b3a14" stopOpacity="0.2" />
			</linearGradient>
			<radialGradient id={`${prefix}-glow`}>
				<stop offset="0" stopColor="#ffd166" stopOpacity="0.5" />
				<stop offset="0.6" stopColor="#ffb347" stopOpacity="0.14" />
				<stop offset="1" stopColor="#ffb347" stopOpacity="0" />
			</radialGradient>
		</>
	);
}
