"use client";

import type { ComponentType, ReactNode, RefObject } from "react";

import { useOnScreen } from "@/hooks/use-on-screen";
import { usePrefersReducedMotion } from "@/hooks/use-seasonal-theme";
import {
	type PreviewDrawing,
	type PreviewValue,
	SETTING_PREVIEWS,
} from "@/lib/setting-previews";

import { CHAT_DRAWINGS } from "./chat-drawings";
import { PreviewFrame } from "./frame";
import { HUD_DRAWINGS } from "./hud-drawings";
import { type DrawingProps, HEIGHT, WIDTH } from "./shapes";
import { SITE_DRAWINGS } from "./site-drawings";
import { WORLD_DRAWINGS } from "./world-drawings";

const DRAWINGS: Record<PreviewDrawing, ComponentType<DrawingProps>> = {
	...CHAT_DRAWINGS,
	...HUD_DRAWINGS,
	...SITE_DRAWINGS,
	...WORLD_DRAWINGS,
};

/** The drawings with something that moves; the others watch nothing. */
const MOVES: ReadonlySet<PreviewDrawing> = new Set([
	"effects",
	"gameSnow",
	"levelHudAnimation",
	"lite",
	"respawnEffect",
	"siteSnow",
]);

/** The window of a drawing. The browser skips it while it is off screen. */
function Picture({
	children,
	watch,
}: {
	children: ReactNode;
	watch?: RefObject<HTMLSpanElement | null>;
}) {
	return (
		<span
			aria-hidden="true"
			className="pointer-events-none block w-20 shrink-0 select-none sm:w-28"
			ref={watch}
		>
			<PreviewFrame className="bg-background [content-visibility:auto]">
				<svg
					aria-hidden="true"
					className="absolute inset-0 size-full"
					viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
				>
					{children}
				</svg>
			</PreviewFrame>
		</span>
	);
}

type Shown = Omit<DrawingProps, "moving">;

/** Moves only on screen, and never with reduced motion or low performance. */
function MovingPreview({
	drawing: Drawing,
	...shown
}: Shown & { drawing: ComponentType<DrawingProps> }) {
	const still = usePrefersReducedMotion();
	const { onScreen, ref } = useOnScreen<HTMLSpanElement>(!still);
	return (
		<Picture watch={ref}>
			<Drawing {...shown} moving={onScreen && !still} />
		</Picture>
	);
}

/**
 * The small drawing beside a setting, showing what it does with the value it
 * has now. Nothing for a setting without one (lib/setting-previews.ts).
 * Decoration: the control beside it has the name and the value.
 */
export function SettingPreview({
	id,
	value,
}: {
	id: string;
	/** For a switch where it stands, not what is stored ("hide" settings). */
	value: PreviewValue;
}) {
	const name = SETTING_PREVIEWS[id];
	if (!name) {
		return null;
	}
	const Drawing = DRAWINGS[name];
	const shown = { id, on: Boolean(value), value };
	return MOVES.has(name) ? (
		<MovingPreview {...shown} drawing={Drawing} />
	) : (
		<Picture>
			<Drawing {...shown} moving={false} />
		</Picture>
	);
}
