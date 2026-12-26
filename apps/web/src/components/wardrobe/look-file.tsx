"use client";

import { wardrobeKindOf } from "@hype/contracts/wardrobe-catalog";
import { useState } from "react";

import { LookWait } from "./look-wait";

/**
 * The picture file of a TF2 pose that is drawn in 3D elsewhere, for low
 * performance mode and a browser without 3D. The files in public/art/looks are
 * the stills look-still.tsx draws of TF2's own models, saved. A pose TF2 added
 * later has none yet, and shows the faint sign.
 */
export function LookFile({ id }: { id: string }) {
	const [missing, setMissing] = useState("");
	// An effect has its picture in public/art/unusual (look-image.tsx).
	if (missing === id || wardrobeKindOf(id) === "unusual") {
		return <LookWait id={id} />;
	}
	return (
		// biome-ignore lint/performance/noImgElement: static stills from public/
		// biome-ignore lint/a11y/noNoninteractiveElementInteractions: onError is a load event, not a user interaction
		<img
			alt=""
			className="size-full object-contain"
			decoding="async"
			height={400}
			loading="lazy"
			onError={() => setMissing(id)}
			src={`/art/looks/${id}.webp`}
			width={300}
		/>
	);
}
