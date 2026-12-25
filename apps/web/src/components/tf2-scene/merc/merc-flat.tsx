"use client";

import { paintTintAt } from "@hype/contracts/item-paint";
import { useEffect, useRef, useState } from "react";

import {
	edgeProfile,
	type Pixels,
	paintItemStrip,
	paintStrip,
} from "./flat-strip";
import { lookSprite, type TrailLook, trailRgb } from "./trail";

/** The sprite's pixels, read once it has loaded. */
function useSprite(url: string | null): Pixels | null {
	const [sprite, setSprite] = useState<Pixels | null>(null);
	useEffect(() => {
		setSprite(null);
		if (!url) {
			return;
		}
		let live = true;
		const image = new Image();
		// A design's picture is on media.titan.tf: without this the browser
		// draws it, but does not let the strip read its pixels.
		image.crossOrigin = "anonymous";
		image.decoding = "async";
		image.src = url;
		image
			.decode()
			.then(() => {
				const canvas = document.createElement("canvas");
				canvas.width = image.naturalWidth;
				canvas.height = image.naturalHeight;
				const context = canvas.getContext("2d", { willReadFrequently: true });
				if (!(live && context)) {
					return;
				}
				context.drawImage(image, 0, 0);
				setSprite(context.getImageData(0, 0, canvas.width, canvas.height));
			})
			.catch(() => undefined);
		return () => {
			live = false;
		};
	}, [url]);
	return sprite;
}

/**
 * The trail as one flat strip, for browsers without the 3D scene and for
 * the item hover card: the Titan+ trail tinted its colour, or a Trail
 * item's own sprite repeating along it, in its paint (a gradient's first
 * colour: the strip stands still).
 */
export function MercFlat({ look }: { look: TrailLook }) {
	const canvas = useRef<HTMLCanvasElement>(null);
	const url = lookSprite(look);
	const sprite = useSprite(url);
	const item = Boolean(look.sprite);
	const { color, tint } = look;

	useEffect(() => {
		const element = canvas.current;
		const context = element?.getContext("2d");
		if (!(element && context && sprite)) {
			return;
		}
		const profile = item ? null : edgeProfile(sprite);
		const rgb = item ? paintTintAt(tint) : trailRgb(color);
		const paint = () => {
			const scale = Math.min(window.devicePixelRatio || 1, 2);
			const width = Math.max(1, Math.round(element.clientWidth * scale));
			const height = Math.max(1, Math.round(element.clientHeight * scale));
			element.width = width;
			element.height = height;
			const pixels = context.createImageData(width, height);
			if (profile) {
				paintStrip(pixels, profile, rgb);
			} else {
				paintItemStrip(pixels, sprite, rgb);
			}
			context.putImageData(pixels, 0, 0);
		};
		paint();
		const observer = new ResizeObserver(paint);
		observer.observe(element);
		return () => observer.disconnect();
	}, [color, item, sprite, tint]);

	if (!url) {
		return (
			<p className="absolute inset-0 flex items-center justify-center text-muted-foreground text-sm">
				No trail
			</p>
		);
	}
	return <canvas className="absolute inset-0 size-full" ref={canvas} />;
}
