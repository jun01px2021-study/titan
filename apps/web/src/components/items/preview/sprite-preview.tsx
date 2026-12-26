"use client";

// A Trail, Emote or AFK Sprite item in game: the merc scene of the Titan+
// trails (a Soldier running on a real map) with the item's own sprite, drawn
// the way titan-effects draws it. The item's picture is the sprite's base texture
// (spritePicture). The hover card gets the trail as a flat strip only, so
// hovering items never loads a map; the dialogs and the market page get
// the 3D scene, which loads when it comes on screen. An Unusual emote or AFK
// sprite (#1727) also shows its picture with the effect behind it.
import type { UnusualEffectView } from "@hype/contracts/unusual-effects";
import { cn } from "@hype/ui/lib/utils";
import dynamic from "next/dynamic";

import { LazyMercScene } from "@/components/tf2-scene/merc/lazy-merc-scene";
import { MercFlat } from "@/components/tf2-scene/merc/merc-flat";
import type { TrailLook } from "@/components/tf2-scene/merc/trail";

const UnusualPicture = dynamic(
	() => import("./unusual-picture").then((m) => m.UnusualPicture),
	// A boundary of its own: the page stays while this loads (#2081).
	{ loading: () => null }
);

const CAPTION = "text-muted-foreground text-xs";

/** The Titan+ fields go unused once the item's sprite is set. */
const trailLook = (sprite: string, tint?: string | null): TrailLook => ({
	color: "",
	sprite,
	tint,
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
	unusual,
	paint,
	compact = false,
	className,
}: {
	kind: SpriteKind;
	/** URL of the item's picture, its sprite. */
	sprite: string;
	name: string;
	/** The effect of an Unusual copy, for what floats over the head. */
	unusual?: UnusualEffectView | null;
	/** The paint of a painted trail (#309), which tints it. */
	paint?: string | null;
	compact?: boolean;
	className?: string;
}) {
	const picture =
		unusual && kind !== "trail" ? (
			<UnusualPicture effect={unusual} image={sprite} name={name} />
		) : null;
	if (compact) {
		// The picture on the card is already an emote's or AFK item's sprite.
		if (kind !== "trail") {
			return picture;
		}
		return (
			<div
				aria-label={`${name} as a trail`}
				className="relative aspect-video w-full overflow-hidden rounded-md bg-[#2a241e]"
				role="img"
			>
				<MercFlat look={trailLook(sprite, paint)} />
			</div>
		);
	}
	const trail = kind === "trail";
	return (
		<figure className={cn("grid gap-2", className)}>
			{picture}
			<LazyMercScene
				emote={trail ? null : sprite}
				label={
					trail
						? `A Soldier running with ${name} behind him`
						: `A Soldier running with ${name} over his head`
				}
				trail={trail ? trailLook(sprite, paint) : NO_TRAIL}
			/>
			<figcaption className={CAPTION}>{CAPTIONS[kind]}</figcaption>
		</figure>
	);
}
