"use client";

/**
 * Smissmas Sleigh Run in the page: one loop flies the game (sleigh-loop.ts),
 * paints it, plays its sounds and tells React when a number on the screen
 * changes. Behind the start button the computer flies.
 */
import type { SleighMoves } from "@hype/contracts/sleigh-replay";
import type { SleighEvent, SleighLoad } from "@hype/contracts/sleigh-state";
import {
	type RefObject,
	useCallback,
	useEffect,
	useRef,
	useState,
} from "react";

import { useStoredValue } from "@/hooks/use-stored-value";
import { playTf2Sound, warmTf2Sounds } from "@/lib/tf2-sound-player";
import {
	advance,
	isShown,
	movesOf,
	newFlight,
	type SleighFlight,
	toss,
} from "./sleigh-loop";
import type { SleighShot } from "./sleigh-painter";
import { createSleighSounds, FIRST_SOUNDS } from "./sleigh-sounds";
import {
	hintOf,
	hudOf,
	type Learned,
	popOf,
	type SleighHint,
	type SleighHud,
	type SleighPop,
	sameHud,
} from "./sleigh-text";
import type { SleighStage } from "./use-sleigh-stage";

export type SleighScreen = "flying" | "over" | "ready";

export interface FinishedSleigh {
	delivered: number;
	finished: boolean;
	mostCombo: number;
	moves: SleighMoves;
	perfect: number;
	presents: number;
	score: number;
	seed: number;
}

const LEARNED_KEY = "titan-arcade:sleigh:learned";
/** The route behind the start button. */
const DEMO_SEED = 1225;
/** Flown this far when the page opens, so there is a street to see. */
const DEMO_TICKS = 260;
const POP_MS = 1100;
/** Steering this far, in metres, is steering on purpose. */
const STEERED = 2.5;

const finishedOf = (flight: SleighFlight): FinishedSleigh => {
	const { delivered, finished, mostCombo, perfect, presents, score, seed } =
		flight.game;
	return {
		delivered,
		finished,
		mostCombo,
		moves: movesOf(flight),
		perfect,
		presents: finished ? presents : 0,
		score,
		seed,
	};
};

/** Learns from what the player does; answers whether that is new. */
function learn(learned: Learned, events: readonly SleighEvent[], x: number) {
	const before = { ...learned };
	learned.steer ||= Math.abs(x) > STEERED;
	for (const event of events) {
		if (event.kind === "land" && event.grade !== "miss") {
			learned[event.load === "coal" ? "coal" : "drop"] = true;
		}
	}
	return learned.coal && learned.drop && !(before.coal && before.drop);
}

export interface SleighPlay {
	/** The flight on now, for the controls. */
	flight: RefObject<SleighFlight | null>;
	hint: SleighHint | null;
	hud: SleighHud | null;
	/** Back to the start button. */
	leave: () => void;
	pause: (on: boolean) => void;
	paused: boolean;
	pop: (SleighPop & { id: number }) | null;
	/** The run on now, once it has ended. */
	result: FinishedSleigh | null;
	screen: SleighScreen;
	start: (seed: number) => void;
	/** Throws a load of the player's. */
	throwNow: (load: SleighLoad) => void;
}

export function useSleigh(
	{ canvas, painter, still }: SleighStage,
	onOver: (result: FinishedSleigh) => void
): SleighPlay {
	const flight = useRef<SleighFlight | null>(null);
	const [screen, setScreen] = useState<SleighScreen>("ready");
	const [paused, setPaused] = useState(false);
	const [hud, setHud] = useState<SleighHud | null>(null);
	const [hint, setHint] = useState<SleighHint | null>(null);
	const [pop, setPop] = useState<SleighPlay["pop"]>(null);
	/** The run on now, once it has ended. */
	const [ended, setEnded] = useState<FinishedSleigh | null>(null);
	const [known, setKnown] = useStoredValue(LEARNED_KEY);
	const [hear] = useState(() => createSleighSounds(playTf2Sound));
	const learned = useRef<Learned>({ coal: false, drop: false, steer: false });
	const now = useRef({ known, onOver, paused, screen });
	now.current = { known, onOver, paused, screen };

	/** What the player sees and hears of one picture of their own flight. */
	const tell = useCallback(
		(own: SleighFlight, events: readonly SleighEvent[], at: number) => {
			const { game } = own;
			const next = hudOf(game);
			setHud((last) => (last && sameHud(last, next) ? last : next));
			hear(events, next.times, at);
			for (const event of events) {
				const said = popOf(event);
				if (said) {
					setPop({ ...said, id: at + Math.random() });
				}
			}
			if (learn(learned.current, events, own.aim.x)) {
				setKnown("1");
			}
			setHint(
				now.current.known || game.phase !== "route"
					? null
					: hintOf(game, learned.current)
			);
		},
		[hear, setKnown]
	);

	// The loop: it stands still while nobody can see it.
	useEffect(() => {
		const node = canvas.current;
		if (!(painter && node)) {
			return;
		}
		let raf = 0;
		let last = 0;
		let seen = true;
		/** The last picture; a canvas that changes its size loses it. */
		let drawn: { own: SleighFlight; size: string } | null = null;
		/** Is this flight on the canvas already, at this size? */
		const isDrawn = (own: SleighFlight) => {
			const size = `${node.width} ${node.height}`;
			const there = drawn?.own === own && drawn.size === size;
			drawn = { own, size };
			return there;
		};
		const demo = () => {
			const next = newFlight(DEMO_SEED, true);
			for (let k = 0; k < DEMO_TICKS; k += 6) {
				advance(next, 0.1);
			}
			return next;
		};
		/** What one picture means: the demo starts again, a run tells its news. */
		const show = (own: SleighFlight, shot: SleighShot, at: number) => {
			if (own.pilot) {
				flight.current = isShown(own) ? demo() : own;
				return;
			}
			if (now.current.screen !== "flying") {
				return;
			}
			tell(own, shot.events, at);
			if (shot.game.phase === "over") {
				setEnded((end) => end ?? finishedOf(own));
			}
			if (isShown(own)) {
				setScreen("over");
				now.current.screen = "over";
			}
		};
		const loop = (at: number) => {
			raf = requestAnimationFrame(loop);
			const seconds = last ? (at - last) / 1000 : 0;
			last = at;
			flight.current ??= demo();
			const own = flight.current;
			const resting = own.pilot ? still : now.current.paused;
			if (!seen || (resting && isDrawn(own))) {
				return;
			}
			const shot = advance(own, resting ? 0 : seconds);
			painter.paint(shot);
			show(own, shot, at);
		};
		const watch = new IntersectionObserver(([entry]) => {
			seen = entry?.isIntersecting ?? true;
		});
		watch.observe(node);
		raf = requestAnimationFrame(loop);
		return () => {
			cancelAnimationFrame(raf);
			watch.disconnect();
		};
	}, [canvas, painter, still, tell]);

	// The run counts the moment it ends, not when its last picture is over.
	useEffect(() => {
		if (ended) {
			now.current.onOver(ended);
		}
	}, [ended]);

	// A hidden tab and a locked phone pause the run.
	useEffect(() => {
		if (screen !== "flying") {
			return;
		}
		const hide = () => {
			if (document.hidden) {
				setPaused(true);
			}
		};
		document.addEventListener("visibilitychange", hide);
		return () => document.removeEventListener("visibilitychange", hide);
	}, [screen]);

	// The wind of the run, and nothing while it is paused.
	const windy = screen === "flying" && !(paused || ended);
	useEffect(
		() =>
			windy
				? playTf2Sound("winter-wind", { loop: true, volume: 0.5 })
				: undefined,
		[windy]
	);

	useEffect(() => {
		if (!pop) {
			return;
		}
		const timer = setTimeout(() => setPop(null), POP_MS);
		return () => clearTimeout(timer);
	}, [pop]);

	const start = useCallback((seed: number) => {
		warmTf2Sounds(FIRST_SOUNDS);
		playTf2Sound("sleigh-bells-1");
		flight.current = newFlight(seed);
		learned.current = { coal: false, drop: false, steer: false };
		setPaused(false);
		setPop(null);
		setEnded(null);
		setHud(hudOf(flight.current.game));
		setScreen("flying");
	}, []);

	const leave = useCallback(() => {
		flight.current = null;
		setHint(null);
		setHud(null);
		setPaused(false);
		setPop(null);
		setEnded(null);
		setScreen("ready");
	}, []);

	const throwNow = useCallback((load: SleighLoad) => {
		const own = flight.current;
		if (own && !own.pilot && !now.current.paused) {
			toss(own, load);
		}
	}, []);

	return {
		flight,
		hint,
		hud,
		leave,
		pause: setPaused,
		paused,
		pop,
		result: ended,
		screen,
		start,
		throwNow,
	};
}
