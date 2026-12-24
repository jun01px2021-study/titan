/**
 * The rows of Settings → Customization that are saved on this device because
 * they are about the device, for the settings search (./settings-index.ts).
 * Everything else there is on the account (#668). React-free.
 */
import type { SettingsRow } from "./settings-notification-rows";

export const DEVICE_ROWS: readonly SettingsRow[] = [
	{
		anchor: "setting-lite",
		description:
			"For a slow phone or PC, lag, low fps or bad performance: still pictures instead of 3D, no moving effects, no blur.",
		label: "Low performance mode",
	},
];
