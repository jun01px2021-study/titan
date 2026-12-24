"use client";

import { type RefObject, useEffect, useRef } from "react";

import type { Selection } from "@/lib/audio/selection";
import type { Crop, Size } from "@/lib/studio/crop";
import { drawFrame } from "@/lib/studio/encode";
import type { StudioSource } from "@/lib/studio/source";

/** Under this far off, the video is where it should be. */
const NEAR_MS = 60;

export interface FramePreview {
	crop: Crop;
	/** The part that plays, or its first moment while paused. */
	cut: Selection;
	out: Size;
	playing: boolean;
}

/** Keeps a video playing round and round inside the cut. */
function playInside(video: HTMLVideoElement, cut: Selection): void {
	const at = video.currentTime * 1000;
	const outside = at < cut.start - NEAR_MS || at >= cut.start + cut.length;
	if (!video.seeking && (outside || video.ended)) {
		video.currentTime = cut.start / 1000;
	}
	if (video.paused) {
		video.play().catch(() => undefined);
	}
}

/**
 * Draws the source on the canvas as the file will look: the cut playing in a
 * loop, or one frame while paused. It keeps off the source while the studio
 * cuts it (`source.locked`).
 */
export function useFramePreview(
	canvas: RefObject<HTMLCanvasElement | null>,
	source: StudioSource,
	preview: FramePreview
): void {
	const latest = useRef(preview);
	latest.current = preview;

	useEffect(() => {
		const context = canvas.current?.getContext("2d");
		if (!context) {
			return;
		}
		const { video } = source;
		const started = performance.now();
		let live = true;
		let handle = 0;
		let waiting = false;
		/** What the canvas shows, so nothing is drawn twice. */
		let shown = "";

		const paint = (image: CanvasImageSource) => {
			const { crop, out } = latest.current;
			drawFrame(context, image, source, out, crop);
		};
		const show = async (at: number, key: string) => {
			waiting = true;
			try {
				const image = await source.frameAt(at);
				if (live) {
					paint(image);
				}
			} catch {
				// Closed, or a frame that does not load: the last one stays.
			}
			shown = key;
			waiting = false;
		};
		const tick = (now: number) => {
			handle = requestAnimationFrame(tick);
			if (waiting || source.locked) {
				return;
			}
			const { crop, cut, out, playing } = latest.current;
			if (video && playing) {
				playInside(video, cut);
				// While it jumps back there may be no frame: keep the last one.
				if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
					paint(video);
				}
				shown = "";
				return;
			}
			const into = playing && cut.length > 0 ? (now - started) % cut.length : 0;
			const at = Math.round(cut.start + into);
			const key = JSON.stringify([at, crop, out]);
			if (key !== shown) {
				show(at, key);
			}
		};
		handle = requestAnimationFrame(tick);
		return () => {
			live = false;
			cancelAnimationFrame(handle);
			video?.pause();
		};
	}, [canvas, source]);
}
