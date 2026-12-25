"use client";

import {
	tf2WardrobeOfImage,
	unusualEffectId,
} from "@hype/contracts/wardrobe-tf2";
import { cn } from "@hype/ui/lib/utils";
import dynamic from "next/dynamic";
import { useState } from "react";

import { LookWait } from "./look-wait";

// The stills that are drawn here bring the 3D stage: loaded with the first one.
const LookStill = dynamic(
	() => import("./look-still").then((m) => m.LookStill),
	{ ssr: false }
);

/** The TF2 look the site draws itself; null for one with a picture file. */
export const drawnLook = (id: string, image: string): string | null =>
	image ? tf2WardrobeOfImage(image) : id;

/**
 * The still of a Wardrobe item, whole in its box: its picture file, or for one
 * of TF2's own effects and stances (#1888) the effect's still, else one drawn
 * on the 3D figure. `live={false}` never draws one, for a picture that only
 * stands behind a 3D figure. A picture that does not load leaves a faint sign,
 * never an empty box (#2009).
 */
export function LookImage({
	className,
	cls,
	id,
	image,
	label = "",
	live = true,
}: {
	className?: string;
	/** The class that does it, where it can. */
	cls?: string;
	id: string;
	image: string;
	/** For screen readers, where no text beside it says what it is. */
	label?: string;
	live?: boolean;
}) {
	const drawn = drawnLook(id, image);
	const effect = drawn ? unusualEffectId(drawn) : undefined;
	const src = effect === undefined ? image : `/art/unusual/${effect}.webp`;
	const [missing, setMissing] = useState("");
	if (missing !== src && (!drawn || effect !== undefined)) {
		return (
			// biome-ignore lint/performance/noImgElement: static stills from public/
			// biome-ignore lint/a11y/noNoninteractiveElementInteractions: onError is a load event, not a user interaction
			<img
				alt={label}
				className={cn("size-full object-contain", className)}
				decoding="async"
				height={300}
				loading="lazy"
				onError={() => setMissing(src)}
				src={src}
				width={300}
			/>
		);
	}
	return (
		<span className={cn("block size-full", className)}>
			{live && drawn ? (
				<LookStill cls={cls} id={drawn} />
			) : (
				<LookWait id={drawn ?? id} />
			)}
			{label ? <span className="sr-only">{label}</span> : null}
		</span>
	);
}
