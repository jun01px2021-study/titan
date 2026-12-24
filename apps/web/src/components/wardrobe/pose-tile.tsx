"use client";

import { poseGroupOf } from "@hype/contracts/poses";
import { WARDROBE, wardrobeKindOf } from "@hype/contracts/wardrobe-catalog";
import { cn } from "@hype/ui/lib/utils";
import { PlayIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { useCallback, useRef, useState, useSyncExternalStore } from "react";

import { useReached } from "@/components/worn-look/use-reached";
import { useLite } from "@/hooks/use-lite";
import { prefersReducedMotion, subscribeReducedMotion } from "@/lib/a11y";
import { itemImageUrl } from "@/lib/items";

import { LookImage } from "./look-image";

// The drawn figure brings the 3D stage: loaded with the first one.
const PoseFigure = dynamic(
	() => import("./pose-figure").then((m) => m.PoseFigure),
	{ ssr: false }
);

const unknown = () => true;

/** The site's own pose a store item's picture shows; undefined for any other
 * item. The shop's lists carry no function of a Site Look. */
export function poseOfImage(image: string): string | undefined {
	const src = itemImageUrl(image);
	const item = WARDROBE.find((one) => one.image === src);
	return item && poseGroupOf(item.kind) ? item.id : undefined;
}

/**
 * A pose in its tile (#1968): the figure fills it, on the player's own class
 * and in the look they last wore in game where that class can do it. One that
 * moves has a play mark and moves while it is on the screen, a few at a time.
 * With reduced motion it stays still. In low performance mode, and until it is
 * drawn, its picture file or a faint sign stands there. The box around it says
 * how large it is.
 */
export function PoseTile({
	className,
	cls,
	id,
	image,
	label,
	size = "small",
}: {
	className?: string;
	/** The class that does it, where it can. */
	cls?: string;
	id: string;
	image: string;
	/** For screen readers, where no text beside it says what it is. */
	label?: string;
	size?: "large" | "small";
}) {
	const tile = useRef<HTMLSpanElement>(null);
	const lite = useLite();
	const quiet = useSyncExternalStore(
		subscribeReducedMotion,
		prefersReducedMotion,
		unknown
	);
	const reached = useReached(tile);
	const [drawnId, setDrawnId] = useState("");
	const onDrawn = useCallback(() => setDrawnId(id), [id]);
	const drawing = reached && lite === false;
	const moving = poseGroupOf(wardrobeKindOf(id) ?? "")?.id === "moving";
	return (
		<span
			className={cn("relative block size-full select-none", className)}
			ref={tile}
		>
			<LookImage
				className={cn(
					"absolute inset-0",
					drawing && drawnId === id && "opacity-0"
				)}
				id={id}
				image={image}
				label={label}
				live={false}
			/>
			{drawing ? (
				<PoseFigure
					cls={cls}
					id={id}
					key={id}
					moving={moving}
					onDrawn={onDrawn}
					playable={!quiet}
					size={size}
					tile={tile}
				/>
			) : null}
			{moving ? (
				<span
					aria-hidden="true"
					className="absolute right-0.5 bottom-0.5 grid size-4 place-items-center rounded-full bg-background/90"
				>
					<PlayIcon className="size-2.5 fill-current" />
				</span>
			) : null}
		</span>
	);
}
