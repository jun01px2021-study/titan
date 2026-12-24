"use client";

// The drawn part of a pose's tile (pose-tile.tsx): the figure's still, and
// over it the pictures of the moving one while it is its turn. Loaded with the
// first tile that may draw: the 3D stage comes with it.
import type { MercSpec } from "@hype/tf-stage";
import { cn } from "@hype/ui/lib/utils";
import { type RefObject, useEffect, useRef, useState } from "react";

import { type PoseSize, reelOf, stillOf } from "./pose-booth";
import { REEL_MS, stillFrame } from "./pose-reel";
import { createTurns, type Player } from "./pose-turns";
import { usePoseSpec } from "./use-pose-spec";

const turns = createTurns();
/** How much of a tile has to be on the screen before it moves. */
const IN_VIEW = 0.5;

/** The tile's place among the ones that move: joined while it is on the
 * screen, first in line under the pointer or with the keyboard on it. */
function useTurn(tile: RefObject<HTMLElement | null>, moves: boolean) {
	const [playing, setPlaying] = useState(false);
	const [player] = useState<Player>(() => ({
		start: () => setPlaying(true),
		stop: () => setPlaying(false),
	}));
	useEffect(() => {
		const element = tile.current;
		if (!(element && moves)) {
			return;
		}
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries.at(-1)?.isIntersecting) {
					turns.join(player);
				} else {
					turns.leave(player);
				}
			},
			{ threshold: IN_VIEW }
		);
		observer.observe(element);
		const button = element.closest("button") ?? element;
		const first = () => turns.first(player);
		button.addEventListener("pointerenter", first);
		button.addEventListener("focus", first);
		return () => {
			observer.disconnect();
			button.removeEventListener("pointerenter", first);
			button.removeEventListener("focus", first);
			turns.leave(player);
		};
	}, [moves, player, tile]);
	return { player, playing };
}

/** Plays the pose on `canvas` while it is its turn; true once it shows. */
function useReel(
	canvas: RefObject<HTMLCanvasElement | null>,
	key: string,
	size: PoseSize,
	{ player, playing }: ReturnType<typeof useTurn>
): boolean {
	const [shown, setShown] = useState(false);
	useEffect(() => {
		if (!(playing && key)) {
			return;
		}
		let live = true;
		let timer: number | undefined;
		reelOf(JSON.parse(key) as MercSpec, size, () => live).then((reel) => {
			const pen = canvas.current?.getContext("2d");
			if (!live) {
				return;
			}
			if (!(reel && pen && canvas.current)) {
				turns.leave(player);
				return;
			}
			canvas.current.width = reel.side;
			canvas.current.height = reel.side;
			// From the still's own moment and back to it, so nothing jumps.
			const from = stillFrame(reel.frames);
			let frame = from;
			const step = () => {
				if (document.hidden) {
					return;
				}
				reel.draw(pen, frame);
				frame = (frame + 1) % reel.frames;
				if (frame === from) {
					turns.pass(player);
				}
			};
			step();
			setShown(true);
			timer = window.setInterval(step, REEL_MS);
		});
		return () => {
			live = false;
			window.clearInterval(timer);
			setShown(false);
		};
	}, [canvas, key, player, playing, size]);
	return shown;
}

export function PoseFigure({
	cls,
	id,
	moving,
	onDrawn,
	playable,
	size,
	tile,
}: {
	cls?: string;
	id: string;
	/** The pose is one that moves. */
	moving: boolean;
	/** Its still is there: the picture behind it can go. */
	onDrawn: () => void;
	/** It may move now. */
	playable: boolean;
	size: PoseSize;
	tile: RefObject<HTMLElement | null>;
}) {
	const spec = usePoseSpec(id, cls);
	const key = spec ? JSON.stringify(spec) : "";
	const [still, setStill] = useState<{ key: string; url: string } | null>(null);
	const canvas = useRef<HTMLCanvasElement>(null);
	// A tile moves once it has its picture.
	const drawn = still !== null && still.key === key;
	const shown = useReel(
		canvas,
		drawn ? key : "",
		size,
		useTurn(tile, moving && playable && drawn)
	);
	useEffect(() => {
		if (!key) {
			return;
		}
		let live = true;
		stillOf(JSON.parse(key) as MercSpec, size, moving).then((url) => {
			if (live && url) {
				setStill({ key, url });
				onDrawn();
			}
		});
		return () => {
			live = false;
		};
	}, [key, moving, onDrawn, size]);
	return (
		<>
			{still ? (
				// biome-ignore lint/performance/noImgElement: a still drawn in this browser, as a blob address
				<img
					alt=""
					className={cn(
						"absolute inset-0 size-full object-contain",
						shown && "invisible"
					)}
					decoding="async"
					height={300}
					src={still.url}
					width={300}
				/>
			) : null}
			<canvas
				className={cn(
					"absolute inset-0 size-full object-contain",
					!shown && "invisible"
				)}
				ref={canvas}
			/>
		</>
	);
}
