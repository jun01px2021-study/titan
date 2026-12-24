"use client";

import { Switch } from "@hype/ui/components/switch";

import { SettingRow } from "@/components/core/setting-controls";
import { MUSIC_TOGGLE_ATTR } from "./music-setting";
import { useMusicToggle } from "./music-toggle";

/** Settings > Customization: the music switch, while the season is on. */
export function MusicSettingRow() {
	const toggle = useMusicToggle();
	if (!toggle) {
		return null;
	}
	return (
		<SettingRow
			description="Carols played softly by the site itself from 1 December to 15 January, starting on your first click or tap. Off by default with the quiet look or reduced motion. Saved on this device."
			id="setting-music"
			label="Christmas music"
		>
			<Switch
				{...{ [MUSIC_TOGGLE_ATTR]: "" }}
				aria-label="Christmas music"
				checked={toggle.on}
				onCheckedChange={toggle.set}
			/>
		</SettingRow>
	);
}
