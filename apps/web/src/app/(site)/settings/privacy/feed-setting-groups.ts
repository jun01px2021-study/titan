// The switches of the activity feed under the headings of the feed's own
// filter menu (#1739), so both name the same groups. A switch for posts of two
// groups stands in the first one.
import { FEED_GROUPS } from "@hype/contracts/feed-kinds";
import { FEED_SWITCH } from "@hype/contracts/feed-settings";
import type { PlayerSettingsPatch } from "@hype/contracts/player-settings";

import { type ListedSetting, settingsIn } from "@/lib/player-settings";

const GROUPS: readonly {
	id: string;
	kinds: readonly { kind: string }[];
	label: string;
}[] = FEED_GROUPS;
const SWITCH: Readonly<Record<string, string | undefined>> = FEED_SWITCH;

export interface FeedSettingGroup {
	id: string;
	label: string;
	settings: ListedSetting[];
}

export const FEED_SETTING_GROUPS: readonly FeedSettingGroup[] = (() => {
	const left = new Map<string, ListedSetting>(
		settingsIn("feed").map((setting) => [setting.key, setting])
	);
	return GROUPS.map(({ id, kinds, label }) => ({
		id,
		label,
		settings: kinds.flatMap(({ kind }) => {
			const key = SWITCH[kind] ?? "";
			const setting = left.get(key);
			left.delete(key);
			return setting ? [setting] : [];
		}),
	})).filter(({ settings }) => settings.length > 0);
})();

/** The change that turns a whole group on or off. */
export const groupPatch = (
	{ settings }: Pick<FeedSettingGroup, "settings">,
	on: boolean
): PlayerSettingsPatch =>
	Object.fromEntries(
		settings.map(({ key }) => [key, on])
	) as PlayerSettingsPatch;
