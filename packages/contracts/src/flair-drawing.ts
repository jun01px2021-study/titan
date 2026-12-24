// How a drawn look (#1837) is put together. Its picture is one file,
// `/looks/<id>.svg` (apps/web/public/looks), loaded only where the look is
// shown: a still panel on top and one panel per moving layer below it, all of
// one size. A name style has two still panels more: its letters by day, by
// night, then what is drawn round them. An effect has only its small pictures.
// This file names the moves a layer can make; the web app draws them
// (packages/site/src/components/flair/look-art.tsx, apps/web/src/flair-looks.css).

/** Every move a layer can make: transform and opacity only. */
export const LOOK_MOVES = [
	"back",
	"beat",
	"blink",
	"bob",
	"drift",
	"fall",
	"flash",
	"flicker",
	"flip",
	"fly",
	"glow",
	"hop",
	"pass",
	"peek",
	"pop",
	"pulse",
	"recoil",
	"ring",
	"rise",
	"shake",
	"spin",
	"sway",
	"swing",
	"tick",
	"twinkle",
] as const;
export type LookMove = (typeof LOOK_MOVES)[number];

/**
 * One moving layer in words: the move, how long one round takes, then its
 * start and the point it turns around, both optional ("swing 3s",
 * "pass 9s -4s", "spin 6s 0s 94% 50%").
 */
export type LookLayer =
	| `${LookMove} ${number}s`
	| `${LookMove} ${number}s ${number}s`
	| `${LookMove} ${number}s ${number}s ${number}% ${number}%`;

/** How the small pictures of a profile effect travel over the header. */
export const SWARM_PATHS = [
	"arc",
	"burst",
	"cross",
	"dive",
	"fall",
	"hover",
	"march",
	"peek",
	"return",
	"rise",
	"tumble",
	"twinkle",
	"whirl",
] as const;
export type SwarmPath = (typeof SWARM_PATHS)[number];

/**
 * One small picture of an effect in words: its path, how long one trip takes,
 * how many there are and how many pixels wide ("fall 9s 14 26").
 */
export type SwarmLayer = `${SwarmPath} ${number}s ${number} ${number}`;

export interface FlairDrawing {
	/**
	 * The moving layers, back to front. A still look has none. An effect's are
	 * its small pictures, one panel each.
	 */
	layers: readonly (LookLayer | SwarmLayer)[];
	/** The colour a nameplate's strip runs on in, past the drawing's edge. */
	tone?: string;
}

/** One layer, read. */
export function lookMotion(layer: string): {
	/** The point it turns around; undefined for the usual one of its kind. */
	at: string | undefined;
	move: LookMove;
	time: string;
	wait: string;
} {
	const [move, time = "1s", wait = "0s", x, y] = layer.split(" ");
	return {
		at: x && y ? `${x} ${y}` : undefined,
		move: move as LookMove,
		time,
		wait,
	};
}

/** One small picture of an effect, read. */
export function lookSwarm(layer: string): {
	count: number;
	path: SwarmPath;
	seconds: number;
	size: number;
} {
	const [path, time = "8s", count, size] = layer.split(" ");
	return {
		count: Number(count),
		path: path as SwarmPath,
		seconds: Number.parseFloat(time),
		size: Number(size),
	};
}

/** Where a drawn look's picture is, on the site. */
export const lookPicture = (id: string): string => `/looks/${id}.svg`;
