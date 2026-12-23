"use client";

// A Trail, Emote or AFK Sprite item in game: the merc scene of the Titan+
// trails (a Soldier running on a real map) with the item's own sprite, drawn
// the way titan-effects draws it. The item's picture is the sprite's base texture
// (spritePicture). The hover card gets the trail as a flat strip only, so
// hovering items never loads a map; the dialogs and the market page get
// the 3D scene, which loads when it comes on screen.
import { cn } from "@hype/ui/lib/utils";

import { LazyMercScene } from "@/components/tf2-scene/merc/lazy-merc-scene";
import { MercFlat } from "@/components/tf2-scene/merc/merc-flat";
import type { TrailLook } from "@/components/tf2-scene/merc/trail";

const CAPTION = "text-muted-foreground text-xs";

/** The Titan+ fields go unused once the item's sprite is set. */
const trailLook = (sprite: string): TrailLook => ({
	color: "",
	sprite,
	type: 1,
});

const NO_TRAIL: TrailLook = { color: "", type: 0 };

type SpriteKind = "trail" | "emote" | "afk";

const CAPTIONS: Readonly<Record<SpriteKind, string>> = {
	afk: "Over your head while you are AFK, at the size the game draws it.",
	emote: "Over your head, at the size the game draws it.",
	trail:
		"Everyone on the server sees it behind you. Each part of it fades in 1 second.",
};

export function SpritePreview({
	kind,
	sprite,
	name,
	compact = false,
	className,
}: {
	kind: SpriteKind;
	/** URL of the item's picture, its sprite. */
	sprite: string;
	name: string;
	compact?: boolean;
	className?: string;
}) {
	if (compact) {
		// The picture on the card is already an emote's or AFK item's sprite.
		if (kind !== "trail") {
			return null;
		}
		return (
			<div
				aria-label={`${name} as a trail`}
				className="relative aspect-video w-full overflow-hidden rounded-md bg-[#2a241e]"
				role="img"
			>
				<MercFlat look={trailLook(sprite)} />
			</div>
		);
	}
	const trail = kind === "trail";
	return (
		<figure className={cn("grid gap-2", className)}>
			<LazyMercScene
				emote={trail ? null : sprite}
				label={
					trail
						? `A Soldier running with ${name} behind him`
						: `A Soldier running with ${name} over his head`
				}
				trail={trail ? trailLook(sprite) : NO_TRAIL}
			/>
			<figcaption className={CAPTION}>{CAPTIONS[kind]}</figcaption>
		</figure>
	);
}
