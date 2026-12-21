"use client";

import { useQuery } from "@tanstack/react-query";
import {
	PlayerSettingRow,
	SaveNote,
} from "@/components/core/player-setting-rows";
import { SettingsCard } from "@/components/core/setting-controls";
import {
	usePlayerSettings,
	useSavePlayerSettings,
} from "@/components/core/use-player-settings";
import { profileViewKey } from "@/components/social/profile-hover-body";
import { api } from "@/lib/api-client";
import { patchOf, sentenceLabel, settingsIn } from "@/lib/player-settings";

const BADGE_SETTINGS = settingsIn("badges");
const BADGE_KEYS = BADGE_SETTINGS.map(({ key }) => key);

/**
 * Settings > Privacy > Badges (#1242): hide the contributor level, and for
 * staff the admin level or the whole staff role (undercover). Only the rows
 * that apply show: the contributor row to a player with a Contributor badge,
 * the staff rows to staff. Nothing shows for anyone else.
 */
export function BadgesCard({ steamId }: { steamId: string }) {
	const { data } = usePlayerSettings();
	const save = useSavePlayerSettings();
	// The own profile, as the hover card reads it: is there a Contributor badge?
	const profile = useQuery({
		queryFn: () =>
			api.get<{ contributor?: unknown }>(`/api/social/profiles/${steamId}`),
		queryKey: profileViewKey(steamId),
		retry: false,
		staleTime: 5 * 60_000,
	});
	if (!data) {
		return null;
	}
	const contributor = Boolean(profile.data?.contributor);
	const shown = BADGE_SETTINGS.filter(({ key }) =>
		key === "hideContributorLevel"
			? contributor
			: !data.lockedSettings.includes(key)
	);
	if (shown.length === 0) {
		return null;
	}
	return (
		<SettingsCard
			action={<SaveNote keys={BADGE_KEYS} />}
			description="What other players see of your role. You and staff always see it all."
			id="badges"
			title="Badges"
		>
			{shown.map((setting) => (
				<PlayerSettingRow
					key={setting.key}
					label={sentenceLabel(setting.label)}
					onChange={(value, onSaved) =>
						save.mutate(patchOf(setting.key, value), { onSuccess: onSaved })
					}
					setting={setting}
					value={data.values[setting.key]}
				/>
			))}
		</SettingsCard>
	);
}
