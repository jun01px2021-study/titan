"use client";

import { cn } from "@hype/ui/lib/utils";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { useLite } from "@/hooks/use-lite";
import { prefersReducedMotion } from "@/lib/a11y";
import { hoverHost, whileHovered } from "./coin-hover";
import { addLiveCoin } from "./coin-runtime";

/** The currencies that come in 3D. */
export type Coin3DCurrency = "credits" | "luckycoins" | "gems" | "tickets";

/** Device pixels a coin is drawn at, at most: the size of the still. */
const MOST_PX = 512;

/** The still: the 512 master for big coins, the 96 file for small. */
function stillFor(currency: Coin3DCurrency, size: number): string {
	return size > 48
		? `/art/currency/${currency}.webp`
		: `/art/currency/${currency}-96.webp`;
}

/** The browser's data saver is on (Save-Data): show stills, load no 3D. */
export function prefersDataSaver(): boolean {
	const { connection } = navigator as Navigator & {
		connection?: { saveData?: boolean };
	};
	return connection?.saveData === true;
}

/** A coin may be drawn live: no reduced motion, low performance mode, Quiet
 * look or data saver. */
export function canTurn(): boolean {
	if (prefersReducedMotion()) {
		return false;
	}
	if (document.documentElement.hasAttribute("data-quiet")) {
		return false;
	}
	return !prefersDataSaver();
}

/** Runs `start` once the page is idle; returns the cancel. */
function whenIdle(start: () => void): () => void {
	if ("requestIdleCallback" in window) {
		const idle = window.requestIdleCallback(start, { timeout: 2500 });
		return () => window.cancelIdleCallback(idle);
	}
	const timer = setTimeout(start, 1200);
	return () => clearTimeout(timer);
}

/**
 * A currency in 3D: the gold credits coin (default), the green-enamel lucky
 * coin, the cut gem or the wine-red reward ticket, spinning round and round,
 * with a light sweeping across it now and then. All live coins on a page share one
 * WebGL context (coin-runtime.ts), and three.js loads only after the page
 * is idle, so the coin never slows a page's first load. Until then, and with
 * reduced motion, low performance mode, the Quiet look, data saver or no WebGL, the coin is the
 * still picture rendered from the same model (coin-scene.js). Drawing stops
 * while the coin is off screen or the tab is hidden.
 *
 * Use it for one big coin (a wallet, a reward reveal); small coins next to
 * amounts use `CurrencyIcon` (the still, or the `spin` sprite).
 *
 * An item that is a coin gets it from its picture (items/item-image.tsx),
 * which hands over its own `still`: the coin fills that picture's box, and in
 * a list it turns only under the mouse (`turn="hover"`), one at a time.
 */
export function Coin3D({
	currency = "credits",
	size = 96,
	label,
	className,
	still,
	turn = "always",
}: {
	currency?: Coin3DCurrency;
	/** CSS pixels, square. With `still` only until the box is measured. */
	size?: number;
	/** Accessible name; without one the coin is decorative. */
	label?: string;
	className?: string;
	/** The picture its place already draws, with its own words. */
	still?: ReactNode;
	/** "hover": still, and turning while the mouse is on its tile or link. */
	turn?: "always" | "hover";
}) {
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const fill = still !== undefined;
	const lite = useLite();
	const [live, setLive] = useState(false);

	useEffect(() => {
		const canvas = canvasRef.current;
		if (lite !== false || !canvas) {
			return;
		}
		/** Turns the coin while it is on screen, until the returned stop. */
		const begin = () => {
			const box = fill ? Math.min(canvas.clientWidth, canvas.clientHeight) : 0;
			const px = Math.round(
				(box || size) * Math.min(window.devicePixelRatio || 1, 2)
			);
			let stopped = false;
			const coin = addLiveCoin(
				canvas,
				fill ? Math.min(px, MOST_PX) : px,
				// The first frame can come after the mouse has left again.
				() => {
					if (!stopped) {
						setLive(true);
					}
				},
				() => setLive(false),
				currency
			);
			const observer = new IntersectionObserver((entries) => {
				coin.setVisible(entries.at(-1)?.isIntersecting === true);
			});
			observer.observe(canvas);
			return () => {
				stopped = true;
				observer.disconnect();
				coin.stop();
				setLive(false);
			};
		};
		if (turn === "hover") {
			// Asked each time: the player can change it while the page is open.
			return whileHovered(hoverHost(canvas), () =>
				canTurn() ? begin() : () => undefined
			);
		}
		if (!canTurn()) {
			return;
		}
		let stop: (() => void) | null = null;
		const cancel = whenIdle(() => {
			stop = begin();
		});
		return () => {
			cancel();
			stop?.();
		};
	}, [currency, fill, lite, size, turn]);

	const drawing = (
		<canvas
			aria-hidden
			className={cn(
				"absolute inset-0 size-full object-contain opacity-0 transition-[opacity,transform] duration-300",
				live && "opacity-100"
			)}
			// No pixels until the first live frame gives it a size.
			height={0}
			ref={canvasRef}
			width={0}
		/>
	);
	const marks = { "data-coin": currency, "data-live": live ? "" : undefined };
	if (fill) {
		return (
			<span {...marks} className={cn("relative block size-full", className)}>
				<span
					className={cn(
						"block size-full transition-opacity duration-300",
						live && "opacity-0"
					)}
				>
					{still}
				</span>
				{drawing}
			</span>
		);
	}
	const named = label
		? ({ "aria-label": label, role: "img" } as const)
		: ({ "aria-hidden": true } as const);
	return (
		<span
			{...named}
			{...marks}
			className={cn("relative inline-block shrink-0", className)}
			style={{ height: size, width: size }}
		>
			{/* biome-ignore lint/performance/noImgElement: the coin's own still; next/image adds nothing here. */}
			<img
				alt=""
				className={cn(
					"absolute inset-0 size-full object-contain transition-opacity duration-300",
					live && "opacity-0"
				)}
				decoding="async"
				draggable={false}
				height={size}
				loading="lazy"
				src={stillFor(currency, size)}
				width={size}
			/>
			{drawing}
		</span>
	);
}
