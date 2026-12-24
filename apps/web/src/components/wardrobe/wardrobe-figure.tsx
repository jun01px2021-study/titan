"use client";

import type { WardrobeItem } from "@hype/contracts/wardrobe-catalog";
import { Button } from "@hype/ui/components/button";
import { PlayIcon } from "lucide-react";
import { useState } from "react";

import { useLite } from "@/hooks/use-lite";

import { drawnLook, LookImage } from "./look-image";

/**
 * A Wardrobe item's figure with nothing behind it, whole, in the middle of
 * its box: moving when the item moves, else its still. In low performance
 * mode a moving one waits for a press on Play; `play={false}` leaves the
 * button out, where the box has a button or a 3D figure of its own.
 */
export function WardrobeFigure({
	item,
	play = true,
}: {
	item: {
		clip?: string | null;
		image: string;
		name: string;
	} & Pick<WardrobeItem, "id">;
	play?: boolean;
}) {
	const lite = useLite();
	const [asked, setAsked] = useState("");
	const moving = lite === false || asked === item.id;
	return (
		<div className="relative size-full p-4">
			{drawnLook(item.id, item.image) ? (
				<LookImage id={item.id} image={item.image} live={play} />
			) : (
				// biome-ignore lint/performance/noImgElement: static art from public/wardrobe
				<img
					alt=""
					className="size-full object-contain"
					height={600}
					src={(moving && item.clip) || item.image}
					width={450}
				/>
			)}
			{item.clip && lite && play && !moving ? (
				<Button
					aria-label={`Play ${item.name}`}
					className="absolute inset-0 z-10 m-auto w-fit shadow-sm"
					onClick={() => setAsked(item.id)}
					size="sm"
					type="button"
					variant="secondary"
				>
					<PlayIcon aria-hidden="true" className="fill-current" />
					Play
				</Button>
			) : null}
		</div>
	);
}
