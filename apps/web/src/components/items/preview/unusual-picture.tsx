"use client";

import type { UnusualEffectView } from "@hype/contracts/unusual-effects";
import { cn } from "@hype/ui/lib/utils";

import { itemImageUrl } from "@/lib/items";

import { UnusualBackdrop } from "./unusual-backdrop";

/**
 * An Unusual item's own picture with its effect playing behind it (#1727): an
 * emote, an AFK sprite and a custom taunt, whose effect the game plays around
 * the picture over the head or around the dancer.
 */
export function UnusualPicture({
	className,
	effect,
	image,
	name,
}: {
	className?: string;
	effect: UnusualEffectView;
	image: string | null | undefined;
	name: string;
}) {
	return (
		<div
			aria-label={`${name} with the effect ${effect.name}`}
			className={cn(
				"relative isolate grid aspect-video w-full place-items-center overflow-hidden rounded-md bg-[#2a241e]",
				className
			)}
			role="img"
		>
			<UnusualBackdrop className="-z-10" effectId={effect.id} />
			{/* biome-ignore lint/performance/noImgElement: item art is static and served as-is from /assets (no next/image loader) */}
			<img
				alt=""
				className="absolute inset-0 m-auto h-1/2 w-auto object-contain"
				decoding="async"
				height={80}
				src={itemImageUrl(image)}
				width={80}
			/>
		</div>
	);
}
