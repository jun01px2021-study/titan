"use client";

// Settings > Privacy > Activity feed (#755): a switch for each kind of post
// the feed writes about the player (@hype/contracts/feed-settings), under the
// headings of the feed's filter, each with one switch for all of it (#1739).
import { Switch } from "@hype/ui/components/switch";

import {
	PlayerSettingRow,
	SaveNote,
} from "@/components/core/player-setting-rows";
import {
	SettingsCard,
	SettingsSkeleton,
} from "@/components/core/setting-controls";
import {
	usePlayerSettings,
	useSavePlayerSettings,
} from "@/components/core/use-player-settings";
import { QueryError } from "@/components/site/query-state";
import { useT } from "@/i18n/provider";
import {
	patchOf,
	type SettingValue,
	sentenceLabel,
	settingsIn,
} from "@/lib/player-settings";
import {
	FEED_SETTING_GROUPS,
	type FeedSettingGroup,
	groupPatch,
} from "./feed-setting-groups";

const FEED_KEYS = settingsIn("feed").map(({ key }) => key);

type Values = Readonly<Partial<Record<string, SettingValue>>>;

/** The heading of a group with the switch for everything in it. */
function GroupHeading({
	group,
	onChange,
	values,
}: {
	group: FeedSettingGroup;
	onChange: (on: boolean) => void;
	values: Values;
}) {
	const t = useT();
	const on = group.settings.filter(({ key }) => values[key] === true).length;
	const all = group.settings.length;
	return (
		<div className="flex items-center justify-between gap-3 py-3">
			<h3 className="font-semibold">{t(group.label)}</h3>
			<div className="flex shrink-0 items-center gap-3">
				{on > 0 && on < all ? (
					<span className="text-muted-foreground text-xs tabular-nums">
						{t("{count} of {total} on", { count: on, total: all })}
					</span>
				) : null}
				<Switch
					aria-label={t("All of {group}", { group: t(group.label) })}
					checked={on > 0}
					onCheckedChange={onChange}
				/>
			</div>
		</div>
	);
}

export function FeedCard() {
	const t = useT();
	const { data, error, isPending, refetch } = usePlayerSettings({
		onFocus: true,
	});
	const save = useSavePlayerSettings();
	if (isPending) {
		return <SettingsSkeleton rows={4} />;
	}
	if (!data) {
		return (
			<QueryError
				error={error}
				onRetry={refetch}
				title={t("Couldn't load your activity feed settings")}
			/>
		);
	}
	return (
		<SettingsCard
			action={<SaveNote keys={FEED_KEYS} />}
			description={t(
				"What the activity feed may post about you. Turning one off also removes the posts already there. A private profile posts none of these."
			)}
			id="feed"
			title={t("Activity feed")}
		>
			{FEED_SETTING_GROUPS.map((group) => (
				<section className="divide-y py-3 first:pt-0 last:pb-0" key={group.id}>
					<GroupHeading
						group={group}
						onChange={(on) => save.mutate(groupPatch(group, on))}
						values={data.values}
					/>
					{group.settings.map((setting) => (
						<PlayerSettingRow
							key={setting.key}
							label={sentenceLabel(setting.label)}
							onChange={(value, onSaved) =>
								save.mutate(patchOf(setting.key, value), {
									onSuccess: onSaved,
								})
							}
							setting={setting}
							value={data.values[setting.key]}
						/>
					))}
				</section>
			))}
		</SettingsCard>
	);
}
