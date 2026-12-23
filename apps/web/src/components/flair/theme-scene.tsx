"use client";

// The picture of a profile theme (#1616): the scene behind the profile and the
// moving layers over its banner. The art is in public/themes/<slug>, the
// motion in flair-themes.css.
import type { FlairLoadout } from "@hype/contracts/flair-catalog";
import { cn } from "@hype/ui/lib/utils";
import { type CSSProperties, useRef } from "react";

import { ART } from "@/components/flair/art";
import {
	flairSlug,
	ownerAttr,
	wornTheme,
} from "@/components/flair/flair-model";

import { useOnScreen } from "./use-on-screen";

/** The moving layers of each theme, back to front. A still one has none. */
export const THEME_LAYERS: Readonly<
	Record<string, { banner: readonly string[]; page: readonly string[] }>
> = {
	coldfront: {
		banner: ["snow-0", "snow-1"],
		page: ["snow-0", "snow-1", "snow-2"],
	},
	halloween: { banner: ["glow", "float"], page: ["glow", "drift", "float"] },
	mvm: { banner: ["sway", "glow", "rise"], page: ["sway", "glow", "rise"] },
	titan: { banner: ["float"], page: ["glow", "float"] },
	vault: {
		banner: ["twinkle", "twinkle-b"],
		page: ["twinkle", "twinkle-b"],
	},
};

const SNOW = "snow-";

/** A layer's pictures. Snow is one tile, the same by day and by night. */
export function layerFiles(slug: string, layer: string, banner: boolean) {
	const path = `/themes/${slug}/`;
	if (layer.startsWith(SNOW)) {
		return { day: `${path}${layer}.webp`, night: `${path}${layer}.webp` };
	}
	const name = `${path}${banner ? "banner-" : ""}${layer}`;
	return { day: `${name}-day.webp`, night: `${name}-night.webp` };
}

const pictures = (files: Record<string, string>): CSSProperties =>
	Object.fromEntries(
		Object.entries(files).map(([name, file]) => [`--${name}`, `url("${file}")`])
	);

function Layers({ banner = false, slug }: { banner?: boolean; slug: string }) {
	const layers = THEME_LAYERS[slug]?.[banner ? "banner" : "page"] ?? [];
	return layers.map((layer) => (
		<i
			className={cn(
				"theme-layer",
				`theme-layer--${layer}`,
				layer.startsWith(SNOW) && "theme-layer--snow"
			)}
			key={layer}
			style={pictures(layerFiles(slug, layer, banner))}
		/>
	));
}

/** The theme's scene behind the whole page. Nothing without a theme. */
export function ThemeScene({
	flair,
	steamId,
}: {
	flair: FlairLoadout | null | undefined;
	steamId: string;
}) {
	const theme = wornTheme(flair);
	if (!theme) {
		return null;
	}
	const slug = flairSlug(theme);
	const path = `/themes/${slug}/`;
	return (
		<div data-flair-owner={ownerAttr(steamId)}>
			<div
				{...ART}
				className="theme-scene"
				style={pictures({
					day: `${path}day.webp`,
					"day-phone": `${path}day-phone.webp`,
					night: `${path}night.webp`,
					"night-phone": `${path}night-phone.webp`,
				})}
			>
				<Layers slug={slug} />
			</div>
		</div>
	);
}

/** The moving part of a theme over its own banner; still while off screen. */
export function ThemeBannerMotion({ theme }: { theme: string }) {
	const ref = useRef<HTMLSpanElement>(null);
	const onScreen = useOnScreen(ref);
	return (
		<span
			{...ART}
			className="theme-layers"
			data-on-screen={onScreen ? "" : undefined}
			ref={ref}
		>
			<Layers banner slug={flairSlug(theme)} />
		</span>
	);
}

/** The small picture of a theme: a list, a tile, the shop. */
export function ThemeThumb({
	className,
	id,
}: {
	className?: string;
	id: string;
}) {
	return (
		<span
			aria-hidden="true"
			className={cn("theme-thumb", `theme-thumb--${flairSlug(id)}`, className)}
		/>
	);
}
