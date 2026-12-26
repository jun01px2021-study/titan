"use client";

import {
	PLAYER_SETTING_DEFAULTS,
	type PlayerSettingKey,
	type PlayerSettingsResponse,
} from "@hype/contracts/player-settings";
import { Button } from "@hype/ui/components/button";

import { GameSettingRow } from "@/components/core/game-setting-row";
import { SaveNote } from "@/components/core/player-setting-rows";
import {
	SettingRow,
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
	gameSections,
	isOffered,
	patchOf,
	settingsIn,
} from "@/lib/player-settings";

const CARDS = [
	...gameSections(),
	{
		description:
			"Titan Launcher uses these when you are signed in to it. Each can also be kept on one PC, in the app's settings.",
		id: "launcher",
		settings: settingsIn("launcher"),
		title: "Launcher",
	},
].map((card) => ({ ...card, keys: card.settings.map(({ key }) => key) }));

/** The two settings that place the level HUD on screen (#120). */
const PLACE_KEYS = [
	"levelHudX",
	"levelHudY",
] as const satisfies readonly PlayerSettingKey[];

/** Puts the level HUD back where it starts for everyone, top left. */
function LevelHudReset({
	data,
	onReset,
	pending,
}: {
	data: PlayerSettingsResponse;
	onReset: () => void;
	pending: boolean;
}) {
	const t = useT();
	const moved = PLACE_KEYS.some(
		(key) => data.values[key] !== PLAYER_SETTING_DEFAULTS[key]
	);
	const locked = PLACE_KEYS.some((key) => data.lockedSettings.includes(key));
	return (
		<SettingRow
			description={t(
				"Moves the level HUD back to {left}% from the left and {top}% from the top.",
				{
					left: PLAYER_SETTING_DEFAULTS.levelHudX,
					top: PLAYER_SETTING_DEFAULTS.levelHudY,
				}
			)}
			label={t("Reset Level Hud Position")}
		>
			<Button
				disabled={!moved || locked || pending}
				onClick={onReset}
				size="sm"
				variant="outline"
			>
				{t("Reset")}
			</Button>
		</SettingRow>
	);
}

export function GameSettings() {
	const t = useT();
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
				title={t("Couldn't load your settings")}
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
					description={"description" in card ? t(card.description) : undefined}
					id={card.id}
					key={card.id}
					title={t(card.title)}
				>
					{card.settings
						.filter((setting) => isOffered(setting, data.values))
						.map((setting) => (
							<GameSettingRow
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
					{card.id === "hud" ? (
						<LevelHudReset
							data={data}
							onReset={() =>
								save.mutate({
									levelHudX: PLAYER_SETTING_DEFAULTS.levelHudX,
									levelHudY: PLAYER_SETTING_DEFAULTS.levelHudY,
								})
							}
							pending={save.isPending}
						/>
					) : null}
				</SettingsCard>
			))}
		</>
	);
}
