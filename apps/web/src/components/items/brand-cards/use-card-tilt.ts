"use client";

import { type RefObject, useEffect } from "react";
import { prefersReducedMotion } from "@/lib/a11y";

/** Tilt range in degrees, either side of flat. */
const TILT_X = 14;
const TILT_Y = 18;
/** Phone tilt (degrees of device turn) that reaches the full card tilt. */
const GYRO_RANGE = 28;
/** Cards at least this wide follow the phone's gyroscope. */
const GYRO_MIN_WIDTH = 160;

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** Reduced motion or the Quiet look: the card rests and never moves. */
function wantsCalm(): boolean {
	return "quiet" in document.documentElement.dataset || prefersReducedMotion();
}

type OrientationCtor = typeof DeviceOrientationEvent & {
	requestPermission?: () => Promise<"granted" | "denied">;
};

/**
 * Tilts a held card toward the pointer (mouse and pen) over its tile, and
 * toward the phone's tilt on a large card where the browser allows the
 * gyroscope (iOS asks once, on the first tap of the card). Writes `--mx`/`--my`
 * (0 to 1, where the light falls) and `--rx`/`--ry` on the element, and
 * `data-tracking` while it follows; the card's stylesheet does the rest
 * (brand-cards.css, member-card.css). Off for reduced motion and the Quiet look.
 */
export function useCardTilt(ref: RefObject<HTMLElement | null>) {
	useEffect(() => {
		const el = ref.current;
		if (!el || wantsCalm()) {
			return;
		}
		let frame = 0;
		let next: { x: number; y: number } | null = null;
		const paint = () => {
			frame = 0;
			if (!next) {
				return;
			}
			const { x, y } = next;
			el.dataset.tracking = "";
			el.style.setProperty("--mx", x.toFixed(3));
			el.style.setProperty("--my", y.toFixed(3));
			el.style.setProperty("--rx", `${((0.5 - y) * 2 * TILT_X).toFixed(2)}deg`);
			el.style.setProperty("--ry", `${((x - 0.5) * 2 * TILT_Y).toFixed(2)}deg`);
		};
		const aim = (x: number, y: number) => {
			next = { x: clamp01(x), y: clamp01(y) };
			if (!frame) {
				frame = requestAnimationFrame(paint);
			}
		};
		const rest = () => {
			next = null;
			delete el.dataset.tracking;
			for (const name of ["--mx", "--my", "--rx", "--ry"]) {
				el.style.removeProperty(name);
			}
		};
		// The whole tile tilts the card, not just the picture.
		const host =
			el.closest<HTMLElement>("[data-bc-host], button, a, [role='button']") ??
			el;
		const onMove = (e: PointerEvent) => {
			if (e.pointerType === "touch") {
				return;
			}
			const box = el.getBoundingClientRect();
			if (box.width === 0) {
				return;
			}
			aim(
				(e.clientX - box.left) / box.width,
				(e.clientY - box.top) / box.height
			);
		};
		host.addEventListener("pointermove", onMove);
		host.addEventListener("pointerleave", rest);

		// The gyroscope, for a big card on a touch screen.
		let base: { beta: number; gamma: number } | null = null;
		const onTurn = (e: DeviceOrientationEvent) => {
			if (e.beta === null || e.gamma === null) {
				return;
			}
			base ??= { beta: e.beta, gamma: e.gamma };
			aim(
				0.5 + (e.gamma - base.gamma) / (GYRO_RANGE * 2),
				0.5 + (e.beta - base.beta) / (GYRO_RANGE * 2)
			);
		};
		const Orientation = window.DeviceOrientationEvent as
			| OrientationCtor
			| undefined;
		const touch = window.matchMedia?.("(pointer: coarse)").matches === true;
		const big = el.getBoundingClientRect().width >= GYRO_MIN_WIDTH;
		let asked = false;
		const askOnTap = () => {
			if (asked || !Orientation?.requestPermission) {
				return;
			}
			asked = true;
			Orientation.requestPermission()
				.then((answer) => {
					if (answer === "granted") {
						window.addEventListener("deviceorientation", onTurn);
					}
				})
				.catch(() => undefined);
		};
		if (Orientation && touch && big) {
			if (Orientation.requestPermission) {
				el.addEventListener("pointerdown", askOnTap);
			} else {
				window.addEventListener("deviceorientation", onTurn);
			}
		}
		return () => {
			cancelAnimationFrame(frame);
			host.removeEventListener("pointermove", onMove);
			host.removeEventListener("pointerleave", rest);
			el.removeEventListener("pointerdown", askOnTap);
			window.removeEventListener("deviceorientation", onTurn);
		};
	}, [ref]);
}
