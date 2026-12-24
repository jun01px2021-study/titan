// The Unusual effect of the Wardrobe on an avatar (#1897). No hooks, so it
// renders on the server as well.
import { type DrawnEffect, drawnEffect } from "@hype/contracts/drawn-effects";
import { unusualEffectId } from "@hype/contracts/wardrobe-tf2";
import dynamic from "next/dynamic";

import { platform } from "@/lib/platform";
import { ART } from "./art";
import type { FlairContext } from "./flair-model";

const UnusualMotion = dynamic(
	() => import("./unusual-motion").then((m) => m.UnusualMotion),
	{ loading: () => null }
);

/** The still of TF2's effect with this number, or of one we drew ourselves:
 * apps/web/scripts/unusual-art makes both. */
export const unusualStill = (effect: DrawnEffect | number): string =>
	`/art/unusual/${effect}.webp`;

/**
 * One still picture of the effect over the top of the avatar, and on a profile
 * the effect itself, playing. A list keeps the still: a page of players would
 * be a page of moving fires.
 */
export function UnusualArt({
	context,
	id,
}: {
	context: FlairContext;
	id: string;
}) {
	const effect = unusualEffectId(id) ?? drawnEffect(id);
	if (effect === undefined) {
		return null;
	}
	return (
		<span {...ART} className="flair-unusual">
			{/* biome-ignore lint/performance/noImgElement: a small static still, also in the launcher */}
			<img
				alt=""
				decoding="async"
				height={128}
				loading="lazy"
				src={platform().art(unusualStill(effect))}
				width={224}
			/>
			{context === "profile" ? <UnusualMotion effect={effect} /> : null}
		</span>
	);
}
