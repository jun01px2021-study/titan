"use client";

// The 3D present for a page: shows `fallback` (today's drawn present) until
// three.js and the present are ready, loads nothing until the spot is near
// the screen, and keeps the fallback when WebGL is missing or fails. Draws
// only on screen and in a visible tab, and frees the GPU on unmount.
// Reduced motion and the Quiet look: no shake, the reward fades in.
// Data saver and low performance mode: the drawn present stays and three.js never loads, as the coins
// do (`prefersDataSaver` in core/coin/coin-3d.tsx).

import { cn } from "@hype/ui/lib/utils";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { prefersDataSaver } from "@/components/core/coin/coin-3d";
import { useReached } from "@/components/worn-look/use-reached";
import { isLite, prefersReducedMotion } from "@/lib/a11y";

import type { GiftFraming, GiftScene } from "./gift-scene";
import type { GiftReward } from "./reward-kind";
import type { GiftPhase } from "./timeline";
import { type GiftWrap, wrapKey } from "./wraps";

/** Reduced motion, or the site's Quiet look. */
function prefersCalm(): boolean {
	return (
		prefersReducedMotion() ||
		document.documentElement.hasAttribute("data-quiet")
	);
}

/** The drawn present is enough: data saver or low performance mode. */
const staysDrawn = () => prefersDataSaver() || isLite();

/** three.js, the stage kit and the scene code, in one lazy step. */
async function loadScene() {
	const [tf, sceneModule] = await Promise.all([
		import("@hype/tf-stage"),
		import("./gift-scene"),
	]);
	if (!tf.hasWebGL()) {
		return null;
	}
	return {
		createGiftScene: sceneModule.createGiftScene,
		kit: await tf.loadStageKit(),
		MOST_LOSSES: tf.MOST_LOSSES,
		onContextLost: tf.onContextLost,
	};
}

/**
 * Starts loading three.js and the scene code ahead of a present that is
 * about to open (a door the viewer can open), so the 3D present is ready
 * when the reveal starts. Safe to call often: everything loads once.
 */
export function warmGift3D(): void {
	if (staysDrawn()) {
		return;
	}
	loadScene().catch(() => undefined);
}

export function Gift3D({
	wrap,
	phase,
	reward = null,
	bare = false,
	framing = "box",
	fallback,
	className,
	canvasClassName,
	readyWithin,
	onLive,
}: {
	wrap: GiftWrap;
	phase: GiftPhase;
	/** What rises out of the box once it is open. */
	reward?: GiftReward | null;
	/** Wrapped paper only, no ribbon or bow. */
	bare?: boolean;
	framing?: GiftFraming;
	/** The drawn present, shown until the 3D one is ready (and without WebGL). */
	fallback: ReactNode;
	className?: string;
	/** Where the canvas sits in the box (default: over the whole box). */
	canvasClassName?: string;
	/**
	 * Milliseconds after mount past which the 3D present no longer takes
	 * over (a one-off animation the fallback has already played too far).
	 */
	readyWithin?: number;
	/** Told when the 3D present takes over (true) or gives up (false). */
	onLive?: (live: boolean) => void;
}) {
	const box = useRef<HTMLSpanElement>(null);
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const sceneRef = useRef<GiftScene | null>(null);
	const reached = useReached(box);
	const [live, setLive] = useState(false);
	/** How often the graphics were lost; each time the present starts again. */
	const [losses, setLosses] = useState(0);
	const latest = useRef({ onLive, phase, reward });
	latest.current = { onLive, phase, reward };
	const key = `${wrapKey(wrap)}|${bare}|${framing}`;

	// biome-ignore lint/correctness/useExhaustiveDependencies: `key` stands for wrap, bare and framing; phase and reward reach the scene through `latest`.
	useEffect(() => {
		const canvas = canvasRef.current;
		const holder = box.current;
		if (!(reached && canvas && holder)) {
			return;
		}
		const giveUp = () => latest.current.onLive?.(false);
		if (staysDrawn()) {
			giveUp();
			return;
		}
		const mountedAt = performance.now();
		let scene: GiftScene | null = null;
		let cancelled = false;
		let resizer: ResizeObserver | null = null;
		let watcher: IntersectionObserver | null = null;
		let forget: (() => void) | null = null;
		const stop = () => {
			forget?.();
			resizer?.disconnect();
			watcher?.disconnect();
			scene?.dispose();
			scene = null;
			sceneRef.current = null;
		};
		(async () => {
			const loaded = await loadScene().catch(() => null);
			if (cancelled) {
				return;
			}
			if (!loaded || losses > loaded.MOST_LOSSES) {
				giveUp();
				return;
			}
			try {
				scene = loaded.createGiftScene({
					bare,
					calm: prefersCalm(),
					canvas,
					framing,
					kit: loaded.kit,
					wrap,
				});
			} catch {
				giveUp();
				return;
			}
			sceneRef.current = scene;
			forget = loaded.onContextLost(canvas, () => setLosses(losses + 1));
			const size = canvas.getBoundingClientRect();
			scene.resize(size.width, size.height);
			scene.setPhase(latest.current.phase);
			// The reward may land after the lid is off: it rises when it comes.
			scene.setReward(latest.current.reward).catch(() => undefined);
			if (
				readyWithin !== undefined &&
				performance.now() - mountedAt > readyWithin
			) {
				stop();
				giveUp();
				return;
			}
			resizer = new ResizeObserver(([entry]) => {
				if (entry) {
					scene?.resize(entry.contentRect.width, entry.contentRect.height);
				}
			});
			resizer.observe(canvas);
			watcher = new IntersectionObserver((entries) => {
				scene?.setVisible(entries.at(-1)?.isIntersecting === true);
			});
			watcher.observe(holder);
			setLive(true);
			latest.current.onLive?.(true);
		})();
		return () => {
			cancelled = true;
			stop();
			setLive(false);
			giveUp();
		};
	}, [reached, key, losses]);

	useEffect(() => {
		sceneRef.current?.setPhase(phase);
	}, [phase]);

	useEffect(() => {
		sceneRef.current?.setReward(reward);
	}, [reward]);

	return (
		<span className={cn("relative inline-block", className)} ref={box}>
			<span
				aria-hidden={live ? true : undefined}
				className={cn(
					"flex justify-center transition-opacity duration-300",
					live && "invisible opacity-0"
				)}
			>
				{fallback}
			</span>
			<canvas
				className={cn(
					"pointer-events-none absolute opacity-0 transition-opacity duration-300",
					canvasClassName ?? "inset-0 size-full",
					live && "opacity-100"
				)}
				// A new scene needs a new canvas: the old one gave its graphics back
				// and can never draw again.
				key={`${key}|${losses}`}
				ref={canvasRef}
			/>
		</span>
	);
}
