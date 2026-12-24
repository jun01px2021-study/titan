// The pictures the board draws: TF2's own HUD textures (lib/tf2/hud/pictures),
// a class emblem from the site's class sprites where the game shows a small
// class icon, and the map a screen is drawn over. CSS sets the shown size;
// width and height only give the browser the shape before the file arrives.

import type { TfClass } from "@hype/tf-stage";
import { cn } from "@hype/ui/lib/utils";
import type { CSSProperties } from "react";

import { isCornered, pictureUrl } from "@/lib/tf2/hud/pictures";

export function ClassEmblem({ cls }: { cls: TfClass }) {
	return (
		<svg aria-hidden="true" className="hb-emblem" focusable="false">
			<use href={`/avatars/class/${cls}.svg#s`} />
		</svg>
	);
}

/** One of TF2's HUD pictures, filling its box; a colour multiplies it, as TF2's draw colour does. */
export function Picture({
	colour,
	name,
	style,
}: {
	colour?: string;
	name: string;
	style?: CSSProperties;
}) {
	return (
		<i
			className={cn(
				"hb-pic",
				colour && "is-tinted",
				isCornered(name) && "is-cornered"
			)}
			style={
				{
					"--pic": `url("${pictureUrl(name)}")`,
					...(colour ? { color: colour } : {}),
					...style,
				} as CSSProperties
			}
		/>
	);
}

/** The map a screen is drawn over; the builder's own board loads it first. */
export function MapBackdrop({
	className,
	eager,
	set,
}: {
	className?: string;
	eager: boolean;
	set: string;
}) {
	return (
		// biome-ignore lint/performance/noImgElement: a ready webp, drawn by the launcher too, which has no next/image
		<img
			alt=""
			className={className}
			decoding="async"
			height={900}
			loading={eager ? "eager" : "lazy"}
			src={pictureUrl(`maps/${set}`)}
			width={1600}
		/>
	);
}
