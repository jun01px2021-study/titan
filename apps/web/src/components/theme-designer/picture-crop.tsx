"use client";

import {
	THEME_ZOOM_MAX,
	type ThemeCrop,
	type ThemeScene,
} from "@hype/contracts/theme-look";
import { Slider } from "@hype/ui/components/slider";
import { cn } from "@hype/ui/lib/utils";
import {
	type CSSProperties,
	type KeyboardEvent,
	type PointerEvent,
	useEffect,
	useRef,
	useState,
} from "react";

import { dragCrop, zoomCrop } from "./design-model";
import type { Device } from "./fit-frame";

export type PictureScene = Extract<ThemeScene, { kind: "picture" }>;

interface Size {
	height: number;
	width: number;
}

/** A screen has its own part of the picture; no other preview has one. */
type Screen = Extract<Device, "desktop" | "phone">;

const DEVICES: readonly { device: Screen; label: string; shape: string }[] = [
	{ device: "desktop", label: "Desktop", shape: "aspect-video" },
	{ device: "phone", label: "Phone", shape: "aspect-[9/19]" },
];

/** Pixels an arrow key moves the picture; with Shift it is ten times more. */
const STEP = 2;
const ARROWS: Readonly<Record<string, { x: number; y: number }>> = {
	ArrowDown: { x: 0, y: STEP },
	ArrowLeft: { x: -STEP, y: 0 },
	ArrowRight: { x: STEP, y: 0 },
	ArrowUp: { x: 0, y: -STEP },
};

/** The picture's own size, null until it was loaded. */
export function usePictureSize(url: string): Size | null {
	const [known, setKnown] = useState<{ size: Size; url: string } | null>(null);
	useEffect(() => {
		const image = new Image();
		image.onload = () =>
			setKnown({
				size: { height: image.naturalHeight, width: image.naturalWidth },
				url,
			});
		image.src = url;
		return () => {
			image.onload = null;
		};
	}, [url]);
	return known?.url === url ? known.size : null;
}

/** The same picture box as `.theme-picture` (flair-themes-own.css). */
const cropStyle = (url: string, { x, y, zoom }: ThemeCrop): CSSProperties => ({
	backgroundImage: `url("${url}")`,
	backgroundPosition: `${x}% ${y}%`,
	backgroundRepeat: "no-repeat",
	backgroundSize: "cover",
	transform: `scale(${zoom})`,
	transformOrigin: `${x}% ${y}%`,
});

/** One frame: drag the picture in it, or move it with the arrow keys. */
export function CropFrame({
	active,
	crop,
	label,
	onChange,
	onTouch,
	shape,
	size,
	url,
}: {
	active: boolean;
	crop: ThemeCrop;
	label: string;
	onChange: (crop: ThemeCrop) => void;
	/** This frame was touched: the zoom slider is for it now. */
	onTouch: () => void;
	shape: string;
	size: Size | null;
	url: string;
}) {
	const drag = useRef<{ crop: ThemeCrop; x: number; y: number } | null>(null);

	const move = (
		from: ThemeCrop,
		by: { x: number; y: number },
		box: Element
	) => {
		const { height, width } = box.getBoundingClientRect();
		if (size && height > 0) {
			onChange(dragCrop(from, by, { height, width }, size));
		}
	};
	const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
		const by = ARROWS[event.key];
		if (!by) {
			return;
		}
		event.preventDefault();
		const times = event.shiftKey ? 10 : 1;
		move(crop, { x: by.x * times, y: by.y * times }, event.currentTarget);
	};
	const onPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
		drag.current = { crop, x: event.clientX, y: event.clientY };
		event.currentTarget.setPointerCapture(event.pointerId);
	};
	const onPointerMove = (event: PointerEvent<HTMLButtonElement>) => {
		const from = drag.current;
		if (from) {
			move(
				from.crop,
				{ x: event.clientX - from.x, y: event.clientY - from.y },
				event.currentTarget
			);
		}
	};
	const drop = () => {
		drag.current = null;
	};
	return (
		<div className="min-w-0">
			<button
				aria-label={`${label}: drag the picture, or move it with the arrow keys`}
				className={cn(
					"relative block w-full cursor-grab touch-none overflow-hidden rounded-lg bg-muted outline-none ring-1 ring-border focus-visible:ring-3 focus-visible:ring-ring active:cursor-grabbing",
					shape,
					active && "ring-2 ring-primary"
				)}
				onFocus={onTouch}
				onKeyDown={onKeyDown}
				onLostPointerCapture={drop}
				onPointerDown={(event) => {
					onTouch();
					onPointerDown(event);
				}}
				onPointerMove={onPointerMove}
				onPointerUp={drop}
				type="button"
			>
				<span
					aria-hidden="true"
					className="absolute inset-0"
					style={cropStyle(url, crop)}
				/>
			</button>
			<p className="truncate pt-1.5 text-muted-foreground text-xs">{label}</p>
		</div>
	);
}

/** Which part of a picture shows on a desktop and on a phone. */
export function PictureCrop({
	onChange,
	scene,
}: {
	onChange: (scene: PictureScene) => void;
	scene: PictureScene;
}) {
	const [touched, setTouched] = useState<Screen>("desktop");
	const size = usePictureSize(scene.url);
	const zoomLabel =
		touched === "desktop" ? "Zoom on desktop" : "Zoom on phones";
	return (
		<div className="space-y-4">
			<div className="grid grid-cols-[1.778fr_0.474fr] gap-3">
				{DEVICES.map(({ device, label, shape }) => (
					<CropFrame
						active={touched === device}
						crop={scene[device]}
						key={device}
						label={label}
						onChange={(crop) => onChange({ ...scene, [device]: crop })}
						onTouch={() => setTouched(device)}
						shape={shape}
						size={size}
						url={scene.url}
					/>
				))}
			</div>
			<div className="space-y-2">
				<p className="text-sm">{zoomLabel}</p>
				<Slider
					className="py-2"
					max={THEME_ZOOM_MAX}
					min={1}
					onValueChange={(next) => {
						const zoom = Array.isArray(next) ? next[0] : next;
						onChange({
							...scene,
							[touched]: zoomCrop(scene[touched], zoom ?? 1),
						});
					}}
					step={0.05}
					thumbLabel={zoomLabel}
					value={[scene[touched].zoom]}
				/>
			</div>
		</div>
	);
}
