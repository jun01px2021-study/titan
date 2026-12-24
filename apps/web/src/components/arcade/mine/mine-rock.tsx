"use client";

/**
 * The rock: one big button. A press of the mouse, a finger (each finger of a
 * hand counts), Enter or Space is one hit; the pickaxe swings, chips fly and
 * the ore of the hit floats up. Holding a key down is one hit, not many.
 */
import "./mine-rock.css";

import {
	type KeyboardEvent,
	type PointerEvent,
	useCallback,
	useRef,
	useState,
} from "react";
import { prefersReducedMotion } from "@/lib/a11y";
import { playTf2Sound, warmTf2Sounds } from "@/lib/tf2-sound-player";
import { MineArt, RockArt } from "./mine-art";
import { oreText } from "./mine-text";

const SOUND_GAP_MS = 150;
/** Floating amounts on screen at most. */
const FLOATS = 8;
/** The last picture of the rock. */
const OPEN = 5;

interface Float {
	id: number;
	text: string;
	x: number;
	y: number;
}

const ROCK_MOVES: Keyframe[] = [
	{ transform: "none" },
	{ transform: "scale(0.965) rotate(-0.8deg)" },
	{ transform: "none" },
];
const PICK_MOVES: Keyframe[] = [
	{ transform: "rotate(0deg)" },
	{ offset: 0.35, transform: "rotate(-52deg)" },
	{ transform: "rotate(0deg)" },
];

export function MineRock({
	blasts,
	describedBy,
	onHit,
	perHit,
	stage,
}: {
	/** Times the mine was blasted open while the page is open. */
	blasts: number;
	describedBy: string;
	/** One hit; false when it does not count. */
	onHit: () => boolean;
	/** Grains one hit digs. */
	perHit: number;
	stage: number;
}) {
	const rock = useRef<HTMLSpanElement>(null);
	const pick = useRef<HTMLSpanElement>(null);
	/** The press already counted, so its click does not count again. */
	const pressed = useRef(false);
	const soundAt = useRef(0);
	const nextId = useRef(0);
	const [floats, setFloats] = useState<Float[]>([]);

	const strike = useCallback(
		(x: number, y: number) => {
			if (!onHit()) {
				return;
			}
			const now = Date.now();
			if (now - soundAt.current >= SOUND_GAP_MS) {
				if (soundAt.current === 0) {
					warmTf2Sounds(["build", "upgrade", "coins"]);
				}
				soundAt.current = now;
				playTf2Sound("build", { volume: 0.4 });
			}
			if (!prefersReducedMotion()) {
				rock.current?.animate(ROCK_MOVES, 130);
				pick.current?.animate(PICK_MOVES, 170);
			}
			nextId.current += 1;
			const float = { id: nextId.current, text: `+${oreText(perHit)}`, x, y };
			setFloats((list) => [...list.slice(1 - FLOATS), float]);
		},
		[onHit, perHit]
	);

	const onPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
		if (event.button !== 0) {
			return;
		}
		pressed.current = true;
		const box = event.currentTarget.getBoundingClientRect();
		strike(
			((event.clientX - box.left) / box.width) * 100,
			((event.clientY - box.top) / box.height) * 100
		);
	};
	const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
		pressed.current = false;
		if (event.repeat && (event.key === "Enter" || event.key === " ")) {
			event.preventDefault();
		}
	};
	const onClick = () => {
		if (pressed.current) {
			pressed.current = false;
			return;
		}
		// A key, or a screen reader's own click: in the middle of the rock.
		strike(44 + (nextId.current % 4) * 4, 42);
	};

	return (
		<div className="mn-rock-place">
			<button
				aria-describedby={describedBy}
				aria-label="Hit the rock"
				className="mn-rock"
				onClick={onClick}
				onKeyDown={onKeyDown}
				onPointerDown={onPointerDown}
				type="button"
			>
				<span className="mn-rock-body" data-stage={stage} ref={rock}>
					<RockArt className="mn-rock-art" stage={stage} />
					{stage < OPEN ? (
						// The next picture, loaded ahead: the rock never blinks.
						<RockArt className="mn-rock-art mn-rock-next" stage={stage + 1} />
					) : null}
				</span>
				<span aria-hidden="true" className="mn-pick" ref={pick}>
					<MineArt of="pickaxe" />
				</span>
			</button>
			<div aria-hidden="true" className="mn-floats">
				{floats.map((float) => (
					<span
						className="mn-float"
						key={float.id}
						onAnimationEnd={(event) => {
							if (event.target === event.currentTarget) {
								setFloats((list) => list.filter(({ id }) => id !== float.id));
							}
						}}
						style={{ left: `${float.x}%`, top: `${float.y}%` }}
					>
						<span className="mn-dust" />
						<span className="font-display font-extrabold tabular-nums">
							{float.text}
						</span>
					</span>
				))}
			</div>
			{blasts > 0 ? (
				<span aria-hidden="true" className="mn-boom" key={blasts} />
			) : null}
		</div>
	);
}
