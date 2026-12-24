"use client";

import { Button } from "@hype/ui/components/button";
import { PauseIcon, PlayIcon } from "lucide-react";
import {
	type KeyboardEvent,
	type PointerEvent,
	type RefObject,
	useEffect,
	useRef,
	useState,
} from "react";

import { SliderRow } from "@/components/workshop/designer/cut-controls";
import { prefersReducedMotion } from "@/lib/a11y";
import type { Selection } from "@/lib/audio/selection";
import { type Crop, MAX_ZOOM, panCrop, type Size } from "@/lib/studio/crop";
import type { StudioSource } from "@/lib/studio/source";

import { Choices } from "./choices";
import { useFramePreview } from "./use-frame-preview";

const FITS = [
	{ label: "Fill the frame", value: "fill" },
	{ label: "Show all of it", value: "whole" },
] as const;

/** See-through parts of the file show as a checkerboard. */
const CHECKERBOARD =
	"repeating-conic-gradient(rgb(128 128 128 / 0.35) 0% 25%, transparent 0% 50%) 0 0 / 16px 16px";
/** How tall the frame is at most, CSS pixels. */
const TALLEST = 288;
/** An arrow key moves the picture this part of the frame, more with Shift. */
const KEY_STEP = 0.02;
const KEY_BIG_STEP = 0.1;

const ARROWS: Readonly<Record<string, { x: number; y: number }>> = {
	ArrowDown: { x: 0, y: 1 },
	ArrowLeft: { x: -1, y: 0 },
	ArrowRight: { x: 1, y: 0 },
	ArrowUp: { x: 0, y: -1 },
};

/**
 * The frame of the file being made. Drag the picture under it (or use the
 * arrow keys), go closer with the slider; a cut plays in a loop.
 */
export function CropBox({
	canvas,
	crop,
	cut,
	moving,
	onCrop,
	out,
	source,
}: {
	canvas: RefObject<HTMLCanvasElement | null>;
	crop: Crop;
	cut: Selection;
	/** The file will move, so its cut can play here. */
	moving: boolean;
	onCrop: (crop: Crop) => void;
	out: Size;
	source: StudioSource;
}) {
	const holder = useRef<HTMLDivElement>(null);
	const from = useRef<{ x: number; y: number } | null>(null);
	const [playing, setPlaying] = useState(() => !prefersReducedMotion());
	const draggable = crop.fit === "fill";
	useFramePreview(canvas, source, {
		crop,
		cut,
		out,
		playing: moving && playing,
	});

	// Some browsers play a video only while it is on the page.
	useEffect(() => {
		const { video } = source;
		if (!(video && holder.current)) {
			return;
		}
		video.className = "pointer-events-none absolute size-px opacity-0";
		video.setAttribute("aria-hidden", "true");
		holder.current.append(video);
		return () => video.remove();
	}, [source]);

	const pan = (x: number, y: number) =>
		onCrop(panCrop(crop, source, out, { x, y }));

	const onPointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
		from.current = { x: event.clientX, y: event.clientY };
		event.currentTarget.setPointerCapture(event.pointerId);
	};
	const onPointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
		const { height, width } = event.currentTarget.getBoundingClientRect();
		if (!(from.current && width && height)) {
			return;
		}
		pan(
			(event.clientX - from.current.x) / width,
			(event.clientY - from.current.y) / height
		);
		from.current = { x: event.clientX, y: event.clientY };
	};
	const onKeyDown = (event: KeyboardEvent<HTMLCanvasElement>) => {
		const way = ARROWS[event.key];
		if (!(way && draggable)) {
			return;
		}
		event.preventDefault();
		const step = event.shiftKey ? KEY_BIG_STEP : KEY_STEP;
		pan(way.x * step, way.y * step);
	};

	return (
		<div className="grid gap-3">
			<div
				className="relative mx-auto w-full overflow-hidden rounded-lg ring-1 ring-border"
				ref={holder}
				style={{
					aspectRatio: `${out.width} / ${out.height}`,
					background: CHECKERBOARD,
					maxWidth: `${Math.round((TALLEST * out.width) / out.height)}px`,
				}}
			>
				<canvas
					aria-label={
						draggable
							? "Your picture in its frame. Move it with the arrow keys."
							: "Your picture in its frame"
					}
					className={
						draggable
							? "size-full cursor-grab touch-none outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset active:cursor-grabbing"
							: "size-full"
					}
					height={out.height}
					onKeyDown={onKeyDown}
					onLostPointerCapture={() => {
						from.current = null;
					}}
					onPointerDown={draggable ? onPointerDown : undefined}
					onPointerMove={onPointerMove}
					ref={canvas}
					role="img"
					tabIndex={draggable ? 0 : undefined}
					width={out.width}
				/>
				{moving ? (
					<Button
						aria-label={playing ? "Pause the preview" : "Play the preview"}
						className="absolute right-2 bottom-2"
						onClick={() => setPlaying(!playing)}
						size="icon-sm"
						type="button"
						variant="secondary"
					>
						{playing ? <PauseIcon aria-hidden /> : <PlayIcon aria-hidden />}
					</Button>
				) : null}
			</div>
			<div className="grid items-start gap-4 sm:grid-cols-2">
				<Choices
					label="Fit"
					onChange={(fit) => onCrop({ ...crop, fit })}
					options={FITS}
					value={crop.fit}
				/>
				{draggable ? (
					<SliderRow
						label="Zoom"
						max={MAX_ZOOM * 100}
						min={100}
						onChange={(zoom) => onCrop({ ...crop, zoom: zoom / 100 })}
						step={5}
						unit="%"
						value={Math.round(crop.zoom * 100)}
					/>
				) : null}
			</div>
			{draggable ? (
				<p className="text-muted-foreground text-xs">
					Drag the picture to move it in the frame.
				</p>
			) : null}
		</div>
	);
}
