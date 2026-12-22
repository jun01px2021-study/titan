"use client";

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
import {
	gameSections,
	isOffered,
	patchOf,
	settingsIn,
} from "@/lib/player-settings";

const CARDS = [
	...gameSections(),
	{
		description:
			"Saved to your account for Titan Launcher. A later version of the app will use them. For now, set them in the app too.",
		id: "launcher",
		settings: settingsIn("launcher"),
		title: "Launcher",
	},
].map((card) => ({ ...card, keys: card.settings.map(({ key }) => key) }));

export function GameSettings() {
	const { data, error, isPending, refetch } = usePlayerSettings({
		onFocus: true,
	});
	const save = useSavePlayerSettings();
	if (isPending) {
		return <SettingsSkeleton rows={6} />;
	}
	if (!data) {
		return (
			<QueryError
				error={error}
				onRetry={refetch}
				title="Couldn't load your settings"
			/>
		);
	}
	return (
		<>
			<p className="text-muted-foreground text-sm">
				These settings are used by the game servers. You can also change them
				in-game by typing{" "}
				<code className="rounded bg-muted px-1 font-mono text-xs">
					!settings
				</code>{" "}
				in chat. Changes apply after reconnecting.
			</p>
			{CARDS.map((card) => (
				<SettingsCard
					action={<SaveNote keys={card.keys} />}
					description={"description" in card ? card.description : undefined}
					id={card.id}
					key={card.id}
					title={card.title}
				>
					{card.settings
						.filter((setting) => isOffered(setting, data.values))
						.map((setting) => (
							<PlayerSettingRow
								key={setting.key}
								locked={data.lockedSettings.includes(setting.key)}
								lockedOptions={data.lockedOptions[setting.key]}
								onChange={(value, onSaved) =>
									save.mutate(patchOf(setting.key, value), {
										onSuccess: onSaved,
									})
								}
								setting={setting}
								value={data.values[setting.key]}
							/>
						))}
				</SettingsCard>
			))}
		</>
	);
}
