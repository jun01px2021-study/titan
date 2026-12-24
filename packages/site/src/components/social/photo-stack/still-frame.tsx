"use client";

import { PlayIcon } from "lucide-react";
import { type RefObject, useEffect, useRef } from "react";

/** The longer side it is drawn at (px): more than a card ever shows. */
const EDGE = 1200;

/**
 * The first frame of a moving picture, over the picture itself, for players
 * who want nothing to move. A canvas drawn from an animated picture only ever
 * gets its first frame, so nothing else has to be loaded.
 */
export function StillFrame({
	mark,
	picture,
}: {
	/** Shows that a press plays it. */
	mark: boolean;
	picture: RefObject<HTMLImageElement | null>;
}) {
	const canvas = useRef<HTMLCanvasElement>(null);
	useEffect(() => {
		const from = picture.current;
		const to = canvas.current;
		if (!(from && to)) {
			return;
		}
		const draw = () => {
			const { naturalHeight: height, naturalWidth: width } = from;
			if (width === 0 || height === 0) {
				return;
			}
			const scale = Math.min(1, EDGE / Math.max(width, height));
			to.width = Math.round(width * scale);
			to.height = Math.round(height * scale);
			to.getContext("2d")?.drawImage(from, 0, 0, to.width, to.height);
		};
		if (from.complete) {
			draw();
		}
		from.addEventListener("load", draw);
		return () => from.removeEventListener("load", draw);
	}, [picture]);
	return (
		<>
			<canvas className="ps-photo" ref={canvas} />
			{mark ? (
				<span aria-hidden="true" className="ps-play">
					<PlayIcon fill="currentColor" strokeWidth={0} />
				</span>
			) : null}
		</>
	);
}
