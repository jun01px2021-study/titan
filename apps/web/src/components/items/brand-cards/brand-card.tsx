"use client";

import { cn } from "@hype/ui/lib/utils";
import { useRef } from "react";

import { BrandCardArt } from "./brand-card-art";
import type { BrandCardSpec } from "./spec";
import { useCardTilt } from "./use-card-tilt";
import "@/brand-cards.css";

/**
 * One of titan.tf's own cards (Titan+ Access Pass, gift cards) as a held
 * object: it rests at a slight angle, turns toward the pointer, catches the
 * light and, for the foil cards, lets the 2026 accent drift across it.
 * Fills its box; the card keeps its own proportions inside.
 */
export function BrandCard({
	spec,
	label,
	className,
	pose = "held",
}: {
	spec: BrandCardSpec;
	/** Names the card for screen readers; omit where the tile is labelled. */
	label?: string;
	className?: string;
	/** `held` rests at an angle (tiles); `flat` faces the viewer (reveal, dialogs). */
	pose?: "held" | "flat";
}) {
	const ref = useRef<HTMLSpanElement>(null);
	useCardTilt(ref);
	return (
		<span
			className={cn("bc", className)}
			data-kind={spec.kind}
			data-material={spec.kind === "gift" ? spec.material : "plus"}
			data-pose={pose}
			ref={ref}
		>
			<span className="bc-body">
				<BrandCardArt className="bc-art" label={label} live spec={spec} />
			</span>
		</span>
	);
}
