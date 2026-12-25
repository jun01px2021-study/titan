// How often a picture that moves by itself is drawn on this device. It is
// measured, not guessed: a device that keeps up draws every frame, as sharp as
// its screen. One that is clearly slow, frame after frame, draws the idle
// movement less often and less sharp, and if that is not enough the picture
// holds still and is drawn only when it has to change (a drag, a jump, a new
// size). Pure, fed by the picture's own frame loop.

/** Every frame, about 15 times a second, or only when it has to. */
type Level = "full" | "light" | "still";

export interface Pace {
	/** The picture holds still: this may be its last drawing for long. */
	holds: () => boolean;
	/**
	 * Call it once every screen frame with the seconds since the frame before.
	 * `needed`: the picture on screen is out of date. Answers how many seconds
	 * to move the picture on before drawing it, or null to leave it as it is.
	 */
	step: (gap: number, needed: boolean) => number | null;
}

/** Seconds between two drawings of a slow device: every fourth frame of 60. */
const LIGHT_SECONDS = 1 / 16;
/** The longest a picture moves on at once, so it does not jump. */
const MAX_STEP = 0.1;
/** One look at the speed takes at least this long and so many frames. */
const LOOK_SECONDS = 1;
const LOOK_FRAMES = 6;
/** One hiccup (a model being built, another tab) counts no more than this. */
const LONGEST_GAP = 0.25;
/** Slower than 25 frames a second is slow (packages/site slow-device.ts)... */
const SLOW_GAP = 1 / 25;
/** ...when so many looks in a row say it... */
const SLOW_LOOKS = 2;
/** ...and this slow, one look is enough to hold still. */
const STALLED_GAP = 0.15;
/** After so many seconds of smooth frames it may try again, once. */
const SMOOTH_GAP = 1 / 45;
const SMOOTH_SECONDS = 30;

/** Pixels of the picture for one of the page, at most. */
const SHARP = 2;
const SOFT = 1;

/**
 * The pace of one picture. `onSharpness` hears how sharp it may be drawn (the
 * pixel ratio, at most) when that changes; the picture is drawn again in the
 * same frame.
 */
export function createPace(onSharpness?: (most: number) => void): Pace {
	let level: Level = "full";
	let frames = 0;
	let counted = 0;
	let slow = 0;
	let smooth = 0;
	let tried = false;
	/** Seconds since the last drawing. */
	let waited = 0;

	const change = (next: Level) => {
		const before = level;
		level = next;
		slow = 0;
		smooth = 0;
		if ((before === "full") !== (next === "full")) {
			onSharpness?.(next === "full" ? SHARP : SOFT);
		}
	};

	/** Takes one frame into account; true when the pace changed. */
	const look = (gap: number): boolean => {
		frames += 1;
		counted += Math.min(gap, LONGEST_GAP);
		if (counted < LOOK_SECONDS || frames < LOOK_FRAMES) {
			return false;
		}
		const mean = counted / frames;
		const seconds = counted;
		frames = 0;
		counted = 0;
		if (mean > SLOW_GAP) {
			smooth = 0;
			slow += 1;
			if (level === "still" || (slow < SLOW_LOOKS && mean <= STALLED_GAP)) {
				return false;
			}
			change(level === "light" || mean > STALLED_GAP ? "still" : "light");
			return true;
		}
		slow = 0;
		smooth = mean <= SMOOTH_GAP ? smooth + seconds : 0;
		if (level === "full" || tried || smooth < SMOOTH_SECONDS) {
			return false;
		}
		tried = true;
		change("full");
		return true;
	};

	return {
		holds: () => level === "still",
		step(gap, needed) {
			const changed = gap > 0 && look(gap);
			waited += gap;
			const due =
				level === "full" || (level === "light" && waited >= LIGHT_SECONDS);
			if (!(needed || changed || due)) {
				return null;
			}
			const seconds = Math.min(waited, MAX_STEP);
			waited = 0;
			return seconds;
		},
	};
}
