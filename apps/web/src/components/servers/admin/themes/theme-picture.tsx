"use client";

import { skyOf } from "@hype/contracts/staff-server-theme-looks";
import {
	isServerTheme,
	THEME_NONE,
	THEME_RANDOM,
} from "@hype/contracts/staff-server-themes";
import { cn } from "@hype/ui/lib/utils";
import {
	type LucideIcon,
	MapIcon,
	PaletteIcon,
	ShuffleIcon,
} from "lucide-react";

import { hasSkyPicture } from "./preset-model";
import { useThemePresets } from "./theme-queries";

const ICONS = new Map([
	[THEME_NONE, MapIcon],
	[THEME_RANDOM, ShuffleIcon],
]);

function Sky({
	alt,
	className,
	src,
}: {
	alt: string;
	className?: string;
	src: string;
}) {
	return (
		// biome-ignore lint/performance/noImgElement: a small static picture, already sized
		<img
			alt={alt}
			className={cn("aspect-video shrink-0 rounded-lg object-cover", className)}
			decoding="async"
			height={180}
			loading="lazy"
			src={src}
			width={320}
		/>
	);
}

function NoPicture({
	className,
	icon: Icon,
}: {
	className?: string;
	icon: LucideIcon;
}) {
	return (
		<span
			className={cn(
				"flex aspect-video shrink-0 items-center justify-center rounded-lg bg-tint text-muted-foreground",
				className
			)}
		>
			<Icon aria-hidden className="size-5" />
		</span>
	);
}

/** One of the skies to choose from, cut from the sky itself. */
export function SkyPicture({
	className,
	sky,
}: {
	className?: string;
	sky: string;
}) {
	if (!hasSkyPicture(sky)) {
		return <NoPicture className={className} icon={MapIcon} />;
	}
	return (
		<Sky
			alt={`The sky ${skyOf(sky)?.title ?? sky}`}
			className={className}
			src={`/art/themes/skies/${sky}.webp`}
		/>
	);
}

/**
 * The sky of a theme or a preset. The map's own look, random and a mix without
 * a name have no picture of their own, so they get an icon.
 */
export function ThemePicture({
	className,
	name,
}: {
	className?: string;
	name: string;
}) {
	const { presets, titleOf } = useThemePresets();
	if (isServerTheme(name)) {
		return (
			<Sky
				alt={`The sky of ${titleOf(name)}`}
				className={className}
				src={`/art/themes/${name}.webp`}
			/>
		);
	}
	const preset = presets.find((one) => one.name === name);
	return preset ? (
		<SkyPicture className={className} sky={preset.look.sky} />
	) : (
		<NoPicture className={className} icon={ICONS.get(name) ?? PaletteIcon} />
	);
}
