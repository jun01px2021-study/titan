"use client";

import { cn } from "@hype/ui/lib/utils";
import { useEffect, useRef, useState } from "react";

import { useLite } from "@/hooks/use-lite";
import { prefersReducedMotion } from "@/lib/a11y";
import { addLiveCoin } from "./coin-runtime";

/** The currencies that come in 3D. */
export type Coin3DCurrency = "credits" | "luckycoins" | "gems" | "tickets";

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
 */
export function Coin3D({
	currency = "credits",
	size = 96,
	label,
	className,
}: {
	currency?: Coin3DCurrency;
	/** CSS pixels, square. */
	size?: number;
	/** Accessible name; without one the coin is decorative. */
	label?: string;
	className?: string;
}) {
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const lite = useLite();
	const [live, setLive] = useState(false);

	useEffect(() => {
		const canvas = canvasRef.current;
		if (lite !== false || !(canvas && canTurn())) {
			return;
		}
		let coin: ReturnType<typeof addLiveCoin> | null = null;
		let observer: IntersectionObserver | null = null;
		const begin = () => {
			const px = Math.round(size * Math.min(window.devicePixelRatio || 1, 2));
			coin = addLiveCoin(
				canvas,
				px,
				() => setLive(true),
				() => setLive(false),
				currency
			);
			observer = new IntersectionObserver((entries) => {
				coin?.setVisible(entries.some((e) => e.isIntersecting));
			});
			observer.observe(canvas);
		};
		const hasIdle = "requestIdleCallback" in window;
		const idle = hasIdle
			? window.requestIdleCallback(begin, { timeout: 2500 })
			: window.setTimeout(begin, 1200);
		return () => {
			if (hasIdle) {
				window.cancelIdleCallback(idle);
			} else {
				window.clearTimeout(idle);
			}
			observer?.disconnect();
			coin?.stop();
			setLive(false);
		};
	}, [currency, lite, size]);

	const named = label
		? ({ "aria-label": label, role: "img" } as const)
		: ({ "aria-hidden": true } as const);
	return (
		<span
			{...named}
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
				src={stillFor(currency, size)}
				width={size}
			/>
			<canvas
				className={cn(
					"absolute inset-0 size-full opacity-0 transition-opacity duration-300",
					live && "opacity-100"
				)}
				ref={canvasRef}
			/>
		</span>
	);
}
