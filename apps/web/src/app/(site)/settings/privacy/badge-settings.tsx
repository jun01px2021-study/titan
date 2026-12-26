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
import { useT } from "@/i18n/provider";
import { api } from "@/lib/api-client";
import { patchOf, sentenceLabel, settingsIn } from "@/lib/player-settings";

const BADGE_SETTINGS = settingsIn("badges");
const BADGE_KEYS = BADGE_SETTINGS.map(({ key }) => key);

/**
 * Settings > Privacy > Badges (#1242, #1342): the role icons in game chat,
 * the contributor level, and for staff the admin level or the whole staff
 * role (undercover). Only the rows that apply show: Role Icons to a player
 * with a role icon (staff, Titan+ or Contributor), the contributor row to a
 * player with a Contributor badge, the staff rows to staff. Nothing shows for
 * anyone else.
 */
export function BadgesCard({ steamId }: { steamId: string }) {
	const t = useT();
	const { data } = usePlayerSettings();
	const save = useSavePlayerSettings();
	// The own profile, as the hover card reads it: is there a Contributor badge?
	const profile = useQuery({
		queryFn: () =>
			api.get<{ contributor?: unknown; user?: { badge?: unknown } }>(
				`/api/social/profiles/${steamId}`
			),
		queryKey: profileViewKey(steamId),
		retry: false,
		staleTime: 5 * 60_000,
	});
	if (!data) {
		return null;
	}
	const contributor = Boolean(profile.data?.contributor);
	// A staff or Titan+ mark (the profile's badge) or a Contributor badge.
	const roleIcon = contributor || Boolean(profile.data?.user?.badge);
	const shown = BADGE_SETTINGS.filter(({ key }) => {
		if (key === "hideRoleIcons") {
			return roleIcon;
		}
		return key === "hideContributorLevel"
			? contributor
			: !data.lockedSettings.includes(key);
	});
	if (shown.length === 0) {
		return null;
	}
	return (
		<SettingsCard
			action={<SaveNote keys={BADGE_KEYS} />}
			description={t(
				"What other players see of your role. You and staff always see it all."
			)}
			id="badges"
			title={t("Badges")}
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
