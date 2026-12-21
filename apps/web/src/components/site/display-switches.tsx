"use client";

import { DropdownMenuSwitchItem } from "@hype/ui/components/dropdown-menu";
import { Switch } from "@hype/ui/components/switch";
import { MusicIcon, PanelLeftIcon } from "lucide-react";

import { MUSIC_TOGGLE_ATTR } from "@/components/seasonal/music/music-setting";
import { useMusicToggle } from "@/components/seasonal/music/music-toggle";
import { setRailKeptOpen, useRailKeptOpen } from "@/hooks/use-rail-kept-open";

/** Marks the music switch: its own press does not also start the music. */
const MUSIC = { [MUSIC_TOGGLE_ATTR]: "" };

/**
 * Desktop account and Explore menus: "Christmas music" (while the season is
 * on) and "Keep sidebar open" as switch rows under Theme and Accent colour,
 * label left, switch right (#1218). They were loose rows at the foot of the
 * rail before.
 */
export function DisplaySwitchItems({
	rowClassName,
	tileClassName,
}: {
	rowClassName: string;
	tileClassName: string;
}) {
	const music = useMusicToggle();
	const keptOpen = useRailKeptOpen();
	return (
		<>
			{music ? (
				<DropdownMenuSwitchItem
					{...MUSIC}
					checked={music.on}
					className={rowClassName}
					onCheckedChange={(checked) => music.set(checked)}
				>
					<span className={tileClassName}>
						<MusicIcon aria-hidden="true" />
					</span>
					Christmas music
				</DropdownMenuSwitchItem>
			) : null}
			<DropdownMenuSwitchItem
				checked={keptOpen}
				className={rowClassName}
				onCheckedChange={(checked) => setRailKeptOpen(checked)}
			>
				<span className={tileClassName}>
					<PanelLeftIcon aria-hidden="true" />
				</span>
				Keep sidebar open
			</DropdownMenuSwitchItem>
		</>
	);
}

/**
 * Phone sheets: the music switch as a row under Theme and Snow, the same
 * label-left, switch-right row. Phones have no sidebar to keep open.
 */
export function DisplaySwitchRows() {
	const music = useMusicToggle();
	if (!music) {
		return null;
	}
	return (
		<div className="flex items-center justify-between gap-2">
			<span className="font-medium text-sm">Christmas music</span>
			<Switch
				{...MUSIC}
				aria-label="Christmas music"
				checked={music.on}
				onCheckedChange={(checked) => music.set(checked)}
			/>
		</div>
	);
}
