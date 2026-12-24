"use client";

/*
 * One picture of the card stack. Ported from Update Night's attachment
 * carousel (Bencho's Carousel block, MIT, Lorenzo Cabra, see LICENSE in this
 * folder): the card stays flat and straight under the pointer and takes the
 * picture's own shape, so nothing is cut.
 */

import type { CSSProperties } from "react";
import { useCallback, useRef } from "react";

import { movesByItself } from "@/lib/gifs";

import type { StackPhoto } from "./stack-geometry";
import { useReducedMotion } from "./stack-motion";
import { StillFrame } from "./still-frame";

export function StackCard({
	draft = false,
	eager = false,
	imageRef,
	onBroken,
	onMeasure,
	photo,
	ratio,
}: {
	/** In a composer: a press does not open it, so a still GIF has no play mark. */
	draft?: boolean;
	/** Load the picture at once: the first one of a post on screen first. */
	eager?: boolean;
	/** Lets the viewer grow out of this picture when it opens. */
	imageRef?: (node: HTMLImageElement | null) => void;
	/** The picture failed to load, so the stack can leave it out. */
	onBroken?: () => void;
	/** The picture loaded with no size given: its own shape, width over height. */
	onMeasure?: (ratio: number) => void;
	photo: StackPhoto;
	/** The picture's own shape: the card takes it. */
	ratio: number;
}) {
	const shape = {
		"--ps-own": ratio,
		backgroundColor: photo.color,
	} as CSSProperties;
	const sized = photo.width > 0 && photo.height > 0;
	const src = photo.thumb ?? photo.url;
	// Nothing moves until it is pressed: the viewer then plays it.
	const still = useReducedMotion() && movesByItself(src);
	const picture = useRef<HTMLImageElement | null>(null);
	const read = useCallback(
		(img: HTMLImageElement) => {
			if (!sized && img.naturalHeight > 0) {
				onMeasure?.(img.naturalWidth / img.naturalHeight);
			}
		},
		[onMeasure, sized]
	);
	// A picture already in the cache can load before the page wakes up, with
	// no load event to hear, so its shape is also read when it mounts.
	const attach = useCallback(
		(node: HTMLImageElement | null) => {
			imageRef?.(node);
			picture.current = node;
			if (node?.complete) {
				read(node);
			}
		},
		[imageRef, read]
	);
	return (
		<div className="ps-card" style={shape}>
			{/* biome-ignore lint/performance/noImgElement lint/a11y/noNoninteractiveElementInteractions: post pictures from the media host (no next/image loader); onError only drops a broken picture and onLoad only reads its shape */}
			<img
				alt={photo.alt}
				className="ps-photo"
				data-still={still || undefined}
				decoding="async"
				draggable={false}
				height={photo.height || undefined}
				loading={eager ? "eager" : "lazy"}
				onError={onBroken}
				onLoad={(event) => read(event.currentTarget)}
				ref={attach}
				src={src}
				width={photo.width || undefined}
			/>
			{still ? <StillFrame key={src} mark={!draft} picture={picture} /> : null}
		</div>
	);
}
