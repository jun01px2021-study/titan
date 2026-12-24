/**
 * The rows of Settings → Customization that are saved on this device, for the
 * settings search (./settings-index.ts). React-free.
 */
import type { SettingsRow } from "./settings-notification-rows";

export const DEVICE_ROWS: readonly SettingsRow[] = [
	{
		anchor: "setting-quiet",
		description:
			"One calm column: a menu of words, your device's own font, thin lines instead of cards, and no side panels.",
		label: "Quiet look",
	},
	{
		anchor: "setting-lite",
		description:
			"For a slow phone or PC, lag, low fps or bad performance: still pictures instead of 3D, no moving effects, no blur.",
		label: "Low performance mode",
	},
	{
		anchor: "setting-site-snow",
		description: "Falling snow over the site from 1 December to 15 January.",
		label: "Snow",
	},
	{
		anchor: "setting-music",
		description:
			"Carols played softly by the site itself from 1 December to 15 January.",
		label: "Christmas music",
	},
	{
		anchor: "setting-sfx",
		description: "Play sounds when you open crates and buy things.",
		label: "Sounds",
	},
	{
		anchor: "setting-show-flair",
		description:
			"Other players' hats, frames, backdrops, nameplates, name styles, banners and effects.",
		label: "Show other players' flair",
	},
];
