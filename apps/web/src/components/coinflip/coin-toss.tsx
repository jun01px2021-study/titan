"use client";

import { type CSSProperties, useEffect, useRef, useState } from "react";

import { canTurn } from "@/components/core/coin/coin-3d";
import { addLiveCoin } from "@/components/core/coin/coin-runtime";
import type { CoinStage } from "@/components/core/coin/coin-scene";
import { ConfettiBurst } from "@/components/core/micro/confetti-burst";
import { prefersReducedMotion } from "@/lib/a11y";
import { playSfx } from "@/lib/sfx";
import {
	IDLE_TILT,
	idlePose,
	restPose,
	TOSS_MS,
	tossFrom,
	tossPose,
} from "./coin-flight";
import type { Side } from "./types";

/** idle: the lobby waits. still: over before the page opened. */
type CoinState = "idle" | "still" | "toss" | "landed";

/**
 * The edge of the CSS coin: discs between its faces, each this far from
 * the middle (1 is a face).
 */
const EDGES = [-0.8, -0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6, 0.8];

/** No travel: reduced motion or the Quiet look. */
function stillPage() {
	return (
		prefersReducedMotion() ||
		document.documentElement.hasAttribute("data-quiet")
	);
}

/**
 * Draws the coin live in 3D (the shared CoinStage) into the canvas of the
 * returned ref, in the move `state` asks for. `ready` once its first frame
 * is in; never with reduced motion, the Quiet look, data saver or no WebGL.
 */
function useLiveCoin(state: CoinState, side: Side | null) {
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const [ready, setReady] = useState(false);
	const move = useRef({ from: tossFrom(0), side, since: 0, state });

	// A new state starts its move now. A toss takes over from the turn the
	// waiting coin was in, so the coin does not jump.
	useEffect(() => {
		const m = move.current;
		const now = performance.now();
		m.from = tossFrom(m.state === "idle" ? idlePose(now).yaw : 0);
		m.side = side;
		m.since = now;
		m.state = state;
	}, [state, side]);

	useEffect(() => {
		const canvas = canvasRef.current;
		if (!(canvas && canTurn())) {
			return;
		}
		const pose = (stage: CoinStage, now: number) => {
			const m = move.current;
			if (m.state === "idle" || m.side === null) {
				const { yaw, sweep } = idlePose(now);
				stage.pose(yaw, sweep, IDLE_TILT);
				return false;
			}
			const since = now - m.since;
			const p =
				m.state === "toss"
					? tossPose(since / TOSS_MS, m.from, m.side)
					: restPose(m.side, since);
			stage.toss(p.flip, p.yaw, p.sweep);
			return m.state === "toss";
		};
		let coin: ReturnType<typeof addLiveCoin> | null = null;
		let observer: IntersectionObserver | null = null;
		const begin = () => {
			const px = Math.round(
				canvas.clientWidth * Math.min(window.devicePixelRatio || 1, 2)
			);
			coin = addLiveCoin(
				canvas,
				px,
				() => setReady(true),
				() => setReady(false),
				"flip",
				pose
			);
			observer = new IntersectionObserver((entries) => {
				coin?.setVisible(entries.some((e) => e.isIntersecting));
			});
			observer.observe(canvas);
		};
		const hasIdle = "requestIdleCallback" in window;
		const idle = hasIdle
			? window.requestIdleCallback(begin, { timeout: 1500 })
			: window.setTimeout(begin, 800);
		return () => {
			if (hasIdle) {
				window.cancelIdleCallback(idle);
			} else {
				window.clearTimeout(idle);
			}
			observer?.disconnect();
			coin?.stop();
		};
	}, []);

	return { canvasRef, ready };
}

/**
 * The coin of a coinflip: struck gold, RED's bomb in red enamel on one
 * face and BLU's wrench in blue enamel on the other. While the lobby waits
 * (`side` null) it turns slowly. When the flip is settled in front of the
 * viewer (`live`) it is tossed and lands on the winning side after two
 * seconds; `onLanded` then runs once. A flip that was over before the page
 * opened shows the coin lying on its side, with no toss.
 *
 * The coin is drawn live in 3D once three.js has loaded (the model of the
 * currency coins, coin-scene.js). Until then, and with data saver or no
 * WebGL, it is the CSS coin of arcade-coin.css with pictures of the same
 * model on its faces. A toss is never handed from one to the other half way.
 *
 * The caption is a polite status region, so the result is read out when the
 * coin lands, and not only to the player whose join settled it. Reduced
 * motion and the Quiet look: no toss, the result at once.
 */
export function CoinToss({
	side,
	result,
	live,
	celebrate = false,
	onLanded,
}: {
	side: Side | null;
	result: string;
	live: boolean;
	/** Confetti as it lands (the viewer won). */
	celebrate?: boolean;
	onLanded?: () => void;
}) {
	const [landed, setLanded] = useState(false);
	const landedCallback = useRef(onLanded);
	landedCallback.current = onLanded;
	const tossing = side !== null && live && !landed;

	useEffect(() => {
		if (!tossing) {
			return;
		}
		const land = () => {
			setLanded(true);
			playSfx("coin");
			landedCallback.current?.();
		};
		const timer = window.setTimeout(land, stillPage() ? 0 : TOSS_MS);
		return () => window.clearTimeout(timer);
	}, [tossing]);

	let state: CoinState = "idle";
	if (side !== null) {
		state = "still";
		if (live) {
			state = landed ? "landed" : "toss";
		}
	}

	const { canvasRef, ready } = useLiveCoin(state, side);
	// The live coin takes over between moves, not in the middle of a toss.
	const [onLive, setOnLive] = useState(false);
	useEffect(() => {
		if (state !== "toss") {
			setOnLive(ready);
		}
	}, [ready, state]);

	const caption = tossing ? "Flipping…" : result;
	return (
		<div className="flex flex-col items-center gap-1">
			<div
				aria-hidden="true"
				className="coin-stage"
				data-live={onLive ? "" : undefined}
				data-side={side ?? undefined}
				data-state={state}
			>
				<span className="coin-shadow" />
				<span className="coin-ring" />
				<div className="coin-lift">
					<div className="coin">
						{EDGES.map((z) => (
							<span
								className="coin-edge"
								key={z}
								style={{ "--z": z } as CSSProperties}
							/>
						))}
						<span className="coin-band" data-turn="x" />
						<span className="coin-band" data-turn="y" />
						<span className="coin-face" data-side="1" />
						<span className="coin-face" data-side="2" />
					</div>
					<canvas className="coin-live" ref={canvasRef} />
				</div>
				{celebrate && state === "landed" ? (
					<ConfettiBurst className="top-[55%]" count={28} spread={130} />
				) : null}
			</div>
			{side === null ? null : (
				<p
					aria-atomic="true"
					className="max-w-56 text-center font-medium text-sm"
					role="status"
				>
					{caption}
				</p>
			)}
		</div>
	);
}
