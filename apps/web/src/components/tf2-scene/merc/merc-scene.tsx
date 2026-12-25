"use client";

import type { TeamId, TfClass } from "@hype/tf-stage";
import { cn } from "@hype/ui/lib/utils";
import { useRef } from "react";

import { MercFlat } from "./merc-flat";
import { lookSprite, type TrailLook, trailLabel } from "./trail";
import { useMercWorld } from "./use-merc-world";

export interface MercSceneProps {
	className?: string;
	cls?: TfClass;
	/** An emote's sprite, shown over his head as titan-effects/emote.sp
	 * shows it. Without the 3D scene the sprite alone is shown. */
	emote?: string | null;
	/** Read out in place of the scene; says the class and trail by default. */
	label?: string;
	team?: TeamId;
	/** The Titan+ trail as the plugin draws it; type 0 is no trail. */
	trail: TrailLook;
}

/**
 * A TF2 merc running on a real map with his Titan+ sprite trail behind
 * him. It loads when it first comes on screen, pauses off screen and in a
 * hidden tab, and shows one still frame to anyone who asks for reduced
 * motion. Without WebGL, or on a device short of memory, it draws the
 * trail as a flat strip instead. An item's own sprite is shown that way while
 * the map loads too, so nobody looks at an empty box (#2037).
 */
export function MercScene({
	className,
	cls = "soldier",
	emote = null,
	label,
	team = "red",
	trail,
}: MercSceneProps) {
	const frame = useRef<HTMLDivElement>(null);
	const canvas = useRef<HTMLCanvasElement>(null);
	const status = useMercWorld({
		canvas,
		cls,
		emote,
		frame,
		look: trail,
		team,
	});
	let flat = <MercFlat look={trail} />;
	if (emote && !lookSprite(trail)) {
		flat = (
			// biome-ignore lint/performance/noImgElement: a sprite URL from the item (no next/image loader)
			<img
				alt=""
				className="absolute inset-0 m-auto size-24 object-contain"
				decoding="async"
				height={96}
				src={emote}
				width={96}
			/>
		);
	}

	const live = status === "live";
	const itemSprite = Boolean(emote || trail.sprite);

	return (
		<div
			aria-label={label ?? trailLabel(cls, trail)}
			className={cn(
				"relative aspect-video w-full overflow-hidden rounded-[12px] bg-muted",
				className
			)}
			data-scene={status}
			ref={frame}
			role="img"
		>
			{status === "flat" || (itemSprite && !live) ? flat : null}
			{status === "flat" ? null : (
				<canvas
					className={cn("absolute inset-0 size-full", !live && "invisible")}
					ref={canvas}
				/>
			)}
			{status === "loading" ? (
				<p className="absolute inset-x-0 bottom-3 mx-auto w-fit rounded-full bg-background px-2 py-0.5 text-muted-foreground text-xs">
					Loading map
				</p>
			) : null}
		</div>
	);
}
