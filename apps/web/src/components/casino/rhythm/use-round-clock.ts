"use client";

import type { RhythmSong } from "@hype/contracts/rhythm";
import {
	RHYTHM_GOOD_MS,
	RHYTHM_LEAD_MS,
	RHYTHM_ROUND_MS,
	type RhythmGrade,
	type RhythmPress,
} from "@hype/contracts/rhythm-rules";
import { type RefObject, useEffect, useEffectEvent, useState } from "react";
import { playTf2SoundIn } from "@/lib/tf2-sound-player";
import {
	beatMs,
	COUNT_IN,
	laneOf,
	pressCounts,
	type RhythmRun,
	type RunTally,
	rhythmRun,
	rhythmTrack,
} from "./rhythm-run";

/** How long a note comes down before it is on the line. */
const FALL_MS = 1800;
/** A note nobody hit is seen a little past the line. */
const GONE_MS = 2 * RHYTHM_GOOD_MS;
/** Sounds are asked for this far ahead. */
const AHEAD_MS = 400;
const SOUND_EVERY_MS = 100;
/** After the server's own end of the round, so a result is never too early. */
const END_MS = RHYTHM_ROUND_MS + 300;

export interface Playing {
	/** Lucky Coins put in; null for practice. */
	coins: number | null;
	/** Null for practice. */
	id: string | null;
	/** `performance.now()` when the round was opened. */
	origin: number;
	song: RhythmSong;
}

export interface Struck {
	grade: RhythmGrade;
	lane: number;
	/** Counts up, so the same grade twice is shown twice. */
	n: number;
}

interface Drawing {
	notes: RefObject<HTMLDivElement | null>;
	/** The bar with the time that is left. */
	time: RefObject<HTMLDivElement | null>;
}

/** Puts every note that is on its way in its place. `step` 0 moves it freely. */
function drawNotes(
	{ notes: { current: layer }, time: { current: bar } }: Drawing,
	{ notes }: RhythmSong,
	run: RhythmRun,
	at: number,
	step: number
) {
	if (bar) {
		const gone = Math.min(1, Math.max(0, at / RHYTHM_ROUND_MS));
		bar.style.transform = `scaleX(${1 - gone})`;
	}
	if (!layer) {
		return;
	}
	const line = layer.clientHeight;
	for (const [index, note] of notes.entries()) {
		const element = layer.children[index] as HTMLElement | undefined;
		const left = note.at - at;
		const shown = left < FALL_MS && left > -GONE_MS && !run.isHit(index);
		if (element && shown) {
			const place = step > 0 ? Math.ceil(left / step) * step : left;
			element.style.transform = `translateY(${line * (1 - place / FALL_MS)}px)`;
		}
		if (element) {
			element.style.visibility = shown ? "visible" : "hidden";
		}
	}
}

const isTyping = (target: EventTarget | null): boolean =>
	target instanceof HTMLElement &&
	(target.isContentEditable ||
		["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName));

/**
 * Runs the clock of a round: draws the notes, plays the beat, takes the keys
 * and says when it is over. `delay` is how late this device plays its sound:
 * the notes and the presses are moved by it, so what is seen, heard and
 * pressed is one moment. With `still` the notes step down with the beat
 * instead of gliding.
 */
export function useRoundClock({
	delay,
	drawing,
	earlier,
	onEnd,
	onPress,
	playing: { origin, song },
	still,
}: {
	delay: number;
	drawing: Drawing;
	earlier: readonly RhythmPress[];
	onEnd: () => void;
	onPress: (press: RhythmPress) => void;
	playing: Playing;
	still: boolean;
}) {
	const [run] = useState(() => rhythmRun(song, earlier));
	const [tally, setTally] = useState<RunTally>(run.tally);
	const [struck, setStruck] = useState<Struck | null>(null);
	/** Beats until the first note, while it counts in. */
	const [count, setCount] = useState<number | null>(null);

	const frame = useEffectEvent(() => {
		const at = performance.now() - origin - delay;
		const beat = beatMs(song);
		drawNotes(drawing, song, run, at, still ? beat / 2 : 0);
		setTally(run.pass(at));
		const beats = Math.ceil((RHYTHM_LEAD_MS - at) / beat);
		setCount(beats > 0 && beats <= COUNT_IN ? beats : null);
	});

	/** `when` is the time of the event on the clock of the page. */
	const press = (lane: number, when: number) => {
		const now = performance.now();
		const time = when > now - 1000 && when <= now ? when : now;
		const at = Math.max(0, Math.round(time - origin - delay));
		const one = { at, lane };
		if (!pressCounts(at)) {
			return;
		}
		const grade = run.press(one);
		if (grade) {
			onPress(one);
			setTally(run.tally());
			setStruck((last) => ({ grade, lane, n: (last?.n ?? 0) + 1 }));
		}
	};

	const onKey = useEffectEvent((event: KeyboardEvent) => {
		const lane = isTyping(event.target) ? null : laneOf(event);
		if (lane === null || event.altKey || event.ctrlKey || event.metaKey) {
			return;
		}
		// The arrows would scroll, and the site has keys of its own.
		event.preventDefault();
		event.stopPropagation();
		if (!event.repeat) {
			press(lane, event.timeStamp);
		}
	});

	const end = useEffectEvent(onEnd);

	useEffect(() => {
		let id = 0;
		const loop = () => {
			frame();
			id = requestAnimationFrame(loop);
		};
		id = requestAnimationFrame(loop);
		return () => cancelAnimationFrame(id);
	}, []);

	useEffect(() => {
		const listener = (event: KeyboardEvent) => onKey(event);
		window.addEventListener("keydown", listener, { capture: true });
		return () =>
			window.removeEventListener("keydown", listener, { capture: true });
	}, []);

	// A timer and not a frame: a hidden tab draws no frames.
	useEffect(() => {
		const timer = setTimeout(
			() => end(),
			Math.max(0, origin + END_MS - performance.now())
		);
		return () => clearTimeout(timer);
	}, [origin]);

	useEffect(() => {
		const track = rhythmTrack(song);
		let next = 0;
		const ask = () => {
			const at = performance.now() - origin;
			while ((track[next]?.at ?? Number.POSITIVE_INFINITY) < at + AHEAD_MS) {
				const one = track[next];
				if (one && one.at > at) {
					playTf2SoundIn(one.sound, one.at - at, one.volume);
				}
				next += 1;
			}
		};
		ask();
		const timer = setInterval(ask, SOUND_EVERY_MS);
		return () => clearInterval(timer);
	}, [origin, song]);

	return { count, press, struck, tally };
}
