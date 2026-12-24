import {
	isServerTheme,
	THEME_NONE,
	THEME_RANDOM,
	themeTitle,
} from "@hype/contracts/staff-server-themes";
import { cn } from "@hype/ui/lib/utils";
import { MapIcon, PaletteIcon, ShuffleIcon } from "lucide-react";

const ICONS = new Map([
	[THEME_NONE, MapIcon],
	[THEME_RANDOM, ShuffleIcon],
]);

/**
 * The sky of a theme, cut from the game's own sky. The map's own look and
 * random have no picture of their own, so they get an icon.
 */
export function ThemePicture({
	className,
	name,
}: {
	className?: string;
	name: string;
}) {
	if (!isServerTheme(name)) {
		const Icon = ICONS.get(name) ?? PaletteIcon;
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
	return (
		// biome-ignore lint/performance/noImgElement: a small static picture, already sized
		<img
			alt={`The sky of ${themeTitle(name)}`}
			className={cn("aspect-video shrink-0 rounded-lg object-cover", className)}
			decoding="async"
			height={180}
			loading="lazy"
			src={`/art/themes/${name}.webp`}
			width={320}
		/>
	);
}
